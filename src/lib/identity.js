/**
 * Store identity contract (backlog 31).
 *
 * Every library owns its name, logo, SEO, colours and legal details in the
 * database (`storefront_content` → key `brand`). Nothing here is branded: the
 * shape only describes the fields and supplies neutral defaults so the admin
 * editor always has a complete object to edit.
 *
 * Colours are design tokens with a neutral palette; they are NOT store identity
 * and may keep a default. Every text/URL field starts empty and must be filled
 * by the library owner in Admin → Settings.
 */

/** Neutral design-token palette — safe to keep when a store has not chosen one. */
export const NEUTRAL_PALETTE = {
  primary_color: '#35724e',
  primary_dark: '#2b5c40',
  primary_darker: '#234b35',
  primary_light: '#e8f2ec',
  primary_pale: '#f4f9f5',
};

export const IDENTITY_SHAPE = {
  // identity
  site_name: '',
  title_suffix: '',
  logo_url: '',
  logo_mark: '',
  logo_name: '',
  logo_suffix: '',
  // SEO
  meta_description: '',
  og_image_url: '',
  favicon_url: '',
  apple_touch_icon_url: '',
  icon_192_url: '',
  icon_512_url: '',
  maskable_512_url: '',
  // contact
  contact_email: '',
  // business / legal
  legal_name: '',
  ice: '',
  tax_id: '',
  address: '',
  city: '',
  opening_hours: '',
  map_url: '',
  // social links
  socials: [],
  // design tokens
  ...NEUTRAL_PALETTE,
};

export const IDENTITY_FIELDS = Object.keys(IDENTITY_SHAPE);

/** Fields the storefront cannot run without. */
export const REQUIRED_IDENTITY_FIELDS = ['site_name', 'meta_description'];

/** Optional URL fields validated as https. */
export const HTTPS_URL_FIELDS = [
  'logo_url',
  'og_image_url',
  'favicon_url',
  'apple_touch_icon_url',
  'icon_192_url',
  'icon_512_url',
  'maskable_512_url',
  'map_url',
];

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Merge a partial patch into a base identity without dropping unknown keys.
 * Two admin tabs can save the same JSON row; merging (instead of replacing)
 * keeps fields written by the other tab.
 */
export function mergeIdentity(base, patch) {
  const out = { ...IDENTITY_SHAPE, ...(base || {}) };
  for (const [key, value] of Object.entries(patch || {})) {
    if (value === undefined) continue;
    out[key] = value;
  }
  if (!Array.isArray(out.socials)) out.socials = [];
  return out;
}

/** Display name built from the wordmark parts, falling back to the site name. */
export function identityDisplayName(identity) {
  const parts = [identity?.logo_name, identity?.logo_suffix]
    .map((part) => String(part || '').trim())
    .filter(Boolean);
  if (parts.length) return parts.join(' ');
  return String(identity?.site_name || '').trim();
}

/** Full `<title>` for a route name, or the site name for the home page. */
export function identityTitle(identity, routeTitle) {
  const suffix = String(identity?.title_suffix || '').trim();
  const site = String(identity?.site_name || '').trim() || identityDisplayName(identity);
  if (!routeTitle) return site;
  if (!suffix) return `${routeTitle} | ${site}`;
  return `${routeTitle} | ${suffix}`;
}

/**
 * True when the store has enough identity to render a storefront.
 * Contact is validated separately (phone/WhatsApp live in `app_settings`).
 */
export function isIdentityConfigured(identity, { hasContact = false } = {}) {
  if (!identity) return false;
  const email = String(identity.contact_email || '').trim();
  return (
    String(identity.site_name || '').trim().length > 0 &&
    String(identity.meta_description || '').trim().length > 0 &&
    (hasContact || Boolean(email))
  );
}

/**
 * Validate an identity draft before saving.
 *
 * @param {object} identity
 * @param {{ hasContact?: boolean }} options - `hasContact` is true when a phone
 *   or WhatsApp number is configured in `app_settings`.
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateIdentity(identity, { hasContact = false } = {}) {
  const errors = {};
  const siteName = String(identity?.site_name || '').trim();
  const description = String(identity?.meta_description || '').trim();

  if (!siteName) errors.site_name = 'اسم المتجر مطلوب.';
  else if (siteName.length > 60) errors.site_name = 'اسم المتجر يجب ألا يتجاوز 60 حرفاً.';

  const titleSuffix = String(identity?.title_suffix || '').trim();
  if (titleSuffix.length > 60) errors.title_suffix = 'اللاحقة يجب ألا تتجاوز 60 حرفاً.';

  if (!description) errors.meta_description = 'وصف المتجر مطلوب لمحركات البحث.';
  else if (description.length > 300) errors.meta_description = 'الوصف يجب ألا يتجاوز 300 حرف.';

  const email = String(identity?.contact_email || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.contact_email = 'أدخل بريداً إلكترونياً صالحاً أو اتركه فارغاً.';
  }
  if (!hasContact && !email) {
    errors.contact_email = 'أضف رقم هاتف أو واتساب أو بريداً إلكترونياً واحداً على الأقل.';
  }

  for (const field of HTTPS_URL_FIELDS) {
    const value = String(identity?.[field] || '').trim();
    if (value && !/^https:\/\/\S+$/i.test(value)) {
      errors[field] = 'يجب أن يبدأ الرابط بـ https://';
    }
  }

  for (const key of Object.keys(NEUTRAL_PALETTE)) {
    if (!HEX.test(String(identity?.[key] || ''))) errors[key] = 'أدخل لوناً بصيغة #RRGGBB.';
  }

  for (const social of identity?.socials || []) {
    const url = String(social?.url || '').trim();
    if (url && !/^https:\/\/\S+$/i.test(url)) {
      errors.socials = 'روابط التواصل يجب أن تبدأ بـ https://';
      break;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/** Absolute URL helper used by head tags, canonical links and the sitemap. */
export function absoluteUrl(origin, path = '/') {
  const base = String(origin || '').replace(/\/+$/, '');
  if (!base) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${base}${clean}`;
}
