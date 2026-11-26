import { describe, expect, it } from 'vitest';
import { variantKey, validateImageUpload, COVER_VARIANT_WIDTHS } from '../../worker/lib/media.js';

/**
 * /api/cover-variants writes variants for a cover that already exists. These
 * assertions pin the contract the admin backfill relies on: keys always derive
 * from the EXISTING original (never a new upload) and only real WebP is written.
 */
describe('cover-variants contract (1.3.6 backfill)', () => {
  const KEY = 'covers/1690000000-old-cover-a1b2c3.jpg';

  it('derives every variant key from the existing original, keeping its stem', () => {
    expect(COVER_VARIANT_WIDTHS).toEqual([400, 800, 1200]);
    for (const w of COVER_VARIANT_WIDTHS) {
      expect(variantKey(KEY, w)).toBe(`covers/1690000000-old-cover-a1b2c3-${w}.webp`);
    }
  });

  it('rejects widths we do not generate and keys outside covers/', () => {
    expect(variantKey(KEY, 500)).toBeNull();
    expect(variantKey(KEY, 0)).toBeNull();
    expect(variantKey('covers/../secret.jpg', 400)).toBeNull();
    expect(variantKey('https://x.r2.dev/covers/a.jpg', 400)).toBeNull();
    // A numeric string is not a new key: it coerces into the same allow-listed
    // width, and the key is still derived from the server-side original.
    expect(variantKey(KEY, '400')).toBe(variantKey(KEY, 400));
  });

  it('only accepts bytes that really are WebP', () => {
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(validateImageUpload(webp, 'image/webp')).toMatchObject({ mime: 'image/webp' });
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(validateImageUpload(jpeg, 'image/webp')).toBeNull();
  });
});
