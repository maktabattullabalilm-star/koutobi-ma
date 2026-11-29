import { supabase } from './supabase';
import { DataError, asFetchError } from './dataError';
import { cached } from './queryCache';

/** Contact numbers and grid width change only when an admin saves them. */
const TTL_SETTINGS = 5 * 60 * 1000;

export const PHONE_SETTING_KEY = 'phone_number';
export const WHATSAPP_SETTING_KEY = 'whatsapp_number';
export const BOOKS_PER_ROW_KEY = 'books_per_row';

export const DEFAULT_BOOKS_PER_ROW = 4;
export const BOOKS_PER_ROW_OPTIONS = [4, 6, 8];

/** Accepts only the supported grid widths (4/6/8); anything else falls back to 4. */
export function parseBooksPerRow(value) {
  const n = Number(value);
  return BOOKS_PER_ROW_OPTIONS.includes(n) ? n : DEFAULT_BOOKS_PER_ROW;
}

/** Digits only, e.g. "+212 624-182004" → "212624182004". */
export function normalizeContactDigits(value) {
  return String(value || '').replace(/[^0-9]/g, '');
}

/**
 * Normalize any MA input (0624…, +212624…, 212624…) to wa.me form (212…).
 * Returns the explicit fallback (empty by default) when empty/invalid — there
 * is no bundled phone number.
 */
export function toWhatsAppDigits(value, fallback = '') {
  let d = normalizeContactDigits(value);
  if (!d) return normalizeContactDigits(fallback);
  if (d.startsWith('00212')) d = d.slice(2);
  if (d.startsWith('0') && d.length === 10) d = `212${d.slice(1)}`;
  if (d.length < 11 || d.length > 13) return normalizeContactDigits(fallback);
  return d;
}

/** Normalize to E.164 digits for tel: links (212…). */
export function toPhoneDigits(value, fallback = '') {
  return toWhatsAppDigits(value, fallback);
}

/** tel: href, or null when the store has not configured a number. */
export function telHref(value, fallback = '') {
  const digits = toPhoneDigits(value, fallback);
  return digits ? `tel:+${digits}` : null;
}

/**
 * Human display, LTR-safe. 212624182004 → "+212 624-182004",
 * 0624182004 → "0624-182004". Returns '' when no valid number exists.
 */
export function formatPhoneDisplay(value, fallbackDisplay = '') {
  const d = normalizeContactDigits(value);
  if (/^212[5-7][0-9]{8}$/.test(d)) {
    return `+212 ${d.slice(3, 6)}-${d.slice(6)}`;
  }
  if (/^0[5-7][0-9]{8}$/.test(d)) {
    return `${d.slice(0, 4)}-${d.slice(4)}`;
  }
  if (d) return `+${d}`;
  return fallbackDisplay;
}

/**
 * Public storefront read of both contact numbers. Returns empty strings when
 * the store has not configured them — that is "not configured", not a failure.
 * A failed read THROWS so the UI can show a reload screen instead of silently
 * hiding the contact links as if the store had none.
 */
export function getSiteContacts() {
  return cached('site-contacts', TTL_SETTINGS, readSiteContacts);
}

async function readSiteContacts() {
  const sb = supabase;
  if (!sb) throw new DataError('fetch');
  let data;
  try {
    const result = await sb
      .from('app_settings')
      .select('key,value')
      .in('key', [PHONE_SETTING_KEY, WHATSAPP_SETTING_KEY]);
    if (result.error) throw result.error;
    data = result.data;
  } catch (error) {
    throw asFetchError(error);
  }
  const byKey = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
  const phoneRaw = normalizeContactDigits(byKey[PHONE_SETTING_KEY]);
  const whatsappRaw = normalizeContactDigits(byKey[WHATSAPP_SETTING_KEY]);
  return {
    phone: phoneRaw ? toPhoneDigits(phoneRaw) : '',
    whatsapp: whatsappRaw ? toWhatsAppDigits(whatsappRaw) : '',
  };
}

/**
 * Public storefront read of the books-per-row setting. A missing row means the
 * store kept the default grid; a failed read throws.
 */
export function getBooksPerRow() {
  return cached('books-per-row', TTL_SETTINGS, readBooksPerRow);
}

async function readBooksPerRow() {
  const sb = supabase;
  if (!sb) throw new DataError('fetch');
  let data;
  try {
    const result = await sb.from('app_settings').select('value').eq('key', BOOKS_PER_ROW_KEY).maybeSingle();
    if (result.error) throw result.error;
    data = result.data;
  } catch (error) {
    throw asFetchError(error);
  }
  return parseBooksPerRow(data?.value);
}
