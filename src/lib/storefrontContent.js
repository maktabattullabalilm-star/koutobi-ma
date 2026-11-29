import { supabase } from './supabase';
import { DataError, asFetchError } from './dataError';
import { IDENTITY_SHAPE } from './identity';
import { cached, invalidate } from './queryCache';
import { fetchStorefrontContent } from './catalogApi';

/**
 * Empty shapes for every editable storefront section.
 *
 * The database is the ONLY source of storefront copy. These shapes exist so the
 * admin editor always has a complete object to edit; they deliberately contain
 * no store name, contact details, testimonials or marketing copy. A section
 * with no DB row is returned as `visible: false` and therefore renders nothing.
 *
 * Brand colours are a neutral palette (design tokens, not store identity) so
 * the UI stays styled before/without a brand row.
 */
export const CONTENT_SHAPES = {
  home_hero: {
    slides: [],
  },
  home_categories: {
    title: '',
    description: '',
    link_label: '',
  },
  home_newest: {
    title: '',
    description: '',
    link_label: '',
  },
  home_featured: {
    title: '',
    description: '',
    link_label: '',
  },
  home_how: {
    title: '',
    description: '',
    items: [],
  },
  home_features: {
    items: [],
  },
  home_testimonials: {
    title: '',
    items: [],
  },
  home_cta: {
    title: '',
    description: '',
    shop_label: '',
    whatsapp_label: '',
    note: '',
  },
  product_page: {
    price_badge: '',
    tax_note: '',
    add_label: '',
    buy_label: '',
    support: '',
    details_title: '',
    specs_title: '',
    related_title: '',
  },
  catalog: {
    tagline: '',
  },
  cart: {
    tagline: '',
  },
  checkout: {
    cod_title: '',
    cod_note: '',
    delivery_note: '',
  },
  thankyou: {
    message: '',
    note: '',
  },
  footer: {
    contact_title: '',
    contact_description: '',
    about: '',
    shipping_note: '',
    copyright: '',
  },
  announcement: {
    messages: [],
  },
  brand: { ...IDENTITY_SHAPE },
};

/** Sections change only when an admin saves them; one read serves many visits. */
const TTL_CONTENT = 5 * 60 * 1000;

/**
 * Live storefront content. Missing rows are hidden — never replaced with
 * bundled copy. A failed read THROWS (backlog 31): the UI shows a reload screen
 * instead of pretending every section is simply hidden.
 */
export function getStorefrontContent() {
  return cached('storefront-content', TTL_CONTENT, readStorefrontContent);
}

async function readStorefrontContent() {
  let data;
  try {
    // Edge-cached: every visitor receives the same sections, so Supabase is queried roughly
    // once per colo per TTL rather than once per visitor.
    data = await fetchStorefrontContent();
    if (!Array.isArray(data)) throw new Error('bad payload');
  } catch (error) {
    throw asFetchError(error);
  }
  const rows = Object.fromEntries((data || []).map((row) => [row.key, row]));
  return Object.fromEntries(
    Object.entries(CONTENT_SHAPES).map(([key, shape]) => {
      const row = rows[key];
      return [
        key,
        {
          content: { ...shape, ...(row?.content || {}) },
          visible: row ? row.visible !== false : false,
        },
      ];
    })
  );
}

/** Every section key that exists, so a brand-only row can be created safely. */
export function sectionKeys() {
  return Object.keys(CONTENT_SHAPES);
}

export async function adminSaveStorefrontContent(key, content, visible) {
  const { error } = await supabase
    .from('storefront_content')
    .upsert({ key, content, visible, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw new Error(error.message || 'تعذّر حفظ المحتوى');
  // Drop the cached copy so the storefront shows the edit immediately instead of
  // waiting out the TTL. A cache that hides a fresh save is worse than no cache.
  invalidate('storefront-content');
}

/**
 * Read the raw brand JSON without the empty-shape merge. Used by the admin
 * editor so a save only writes the fields the admin actually changed plus the
 * current row (merge-on-save).
 */
export async function getBrandRow() {
  if (!supabase) throw new DataError('fetch');
  const { data, error } = await supabase
    .from('storefront_content')
    .select('content,visible')
    .eq('key', 'brand')
    .maybeSingle();
  if (error) throw asFetchError(error);
  return { content: data?.content || {}, visible: data?.visible !== false };
}
