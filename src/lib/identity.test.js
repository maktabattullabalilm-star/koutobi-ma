import { describe, expect, it } from 'vitest';
import {
  IDENTITY_SHAPE,
  NEUTRAL_PALETTE,
  absoluteUrl,
  identityDisplayName,
  identityTitle,
  isIdentityConfigured,
  mergeIdentity,
  validateIdentity,
} from './identity';

const complete = {
  ...IDENTITY_SHAPE,
  site_name: 'مكتبة النور',
  meta_description: 'كتب عربية وإسلامية مع توصيل لكل المغرب.',
  contact_email: 'salam@example.com',
};

describe('identity helpers (backlog 31)', () => {
  it('starts from a neutral, unbranded shape', () => {
    expect(IDENTITY_SHAPE.site_name).toBe('');
    expect(IDENTITY_SHAPE.meta_description).toBe('');
    expect(IDENTITY_SHAPE.socials).toEqual([]);
    expect(IDENTITY_SHAPE).toMatchObject(NEUTRAL_PALETTE);
  });

  it('merges a patch without dropping fields written by another tab', () => {
    const base = { ...complete, ice: '001234567890123' };
    const merged = mergeIdentity(base, { site_name: 'مكتبة جديدة' });
    expect(merged.site_name).toBe('مكتبة جديدة');
    expect(merged.ice).toBe('001234567890123');
    expect(merged.meta_description).toBe(complete.meta_description);
  });

  it('treats undefined patch values as "leave unchanged"', () => {
    const merged = mergeIdentity(complete, { site_name: undefined });
    expect(merged.site_name).toBe('مكتبة النور');
  });

  it('builds the display name from the wordmark, then the site name', () => {
    expect(identityDisplayName({ ...complete, logo_name: 'مكتبة', logo_suffix: 'النور' })).toBe(
      'مكتبة النور'
    );
    expect(identityDisplayName(complete)).toBe('مكتبة النور');
    expect(identityDisplayName({ site_name: '  ' })).toBe('');
  });

  it('uses the title suffix only when it is set', () => {
    expect(identityTitle(complete, 'الكتب')).toBe('الكتب | مكتبة النور');
    expect(identityTitle({ ...complete, title_suffix: 'مكتبة النور' }, 'الكتب')).toBe('الكتب | مكتبة النور');
    expect(identityTitle(complete)).toBe('مكتبة النور');
  });

  it('is configured only with name, description and a contact route', () => {
    expect(isIdentityConfigured(complete)).toBe(true);
    expect(isIdentityConfigured({ ...complete, contact_email: '' })).toBe(false);
    expect(isIdentityConfigured({ ...complete, contact_email: '' }, { hasContact: true })).toBe(true);
    expect(isIdentityConfigured({ ...complete, meta_description: '' })).toBe(false);
    expect(isIdentityConfigured(null)).toBe(false);
  });

  it('validates the required fields and formats', () => {
    expect(validateIdentity(complete).valid).toBe(true);

    const empty = validateIdentity({ ...IDENTITY_SHAPE });
    expect(empty.valid).toBe(false);
    expect(empty.errors.site_name).toBeTruthy();
    expect(empty.errors.meta_description).toBeTruthy();
    expect(empty.errors.contact_email).toBeTruthy();

    const bad = validateIdentity({
      ...complete,
      site_name: 'x'.repeat(61),
      contact_email: 'not-an-email',
      logo_url: 'http://insecure.example/logo.png',
      primary_color: 'green',
      socials: [{ network: 'فيسبوك', url: 'http://facebook.com/store' }],
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors.site_name).toBeTruthy();
    expect(bad.errors.contact_email).toBeTruthy();
    expect(bad.errors.logo_url).toBeTruthy();
    expect(bad.errors.primary_color).toBeTruthy();
    expect(bad.errors.socials).toBeTruthy();
  });

  it('accepts a phone-only store', () => {
    const { valid, errors } = validateIdentity({ ...complete, contact_email: '' }, { hasContact: true });
    expect(valid).toBe(true);
    expect(errors).toEqual({});
  });

  it('joins absolute URLs without double slashes', () => {
    expect(absoluteUrl('https://shop.ma/', 'book/1')).toBe('https://shop.ma/book/1');
    expect(absoluteUrl('', '/book/1')).toBe('/book/1');
  });
});
