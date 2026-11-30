import { IDENTITY_SHAPE } from '../../src/lib/identity.js';

/**
 * Store identity at the edge (backlog 31).
 *
 * Reads the public `storefront_content` brand row with the anon key, caches it
 * for a minute (admin edits reach crawlers within the TTL, humans immediately
 * through the SPA) and returns `null` when the data cannot be read — the caller
 * must answer 503 instead of serving a wrong-brand page.
 */

const CACHE_TTL_SECONDS = 60;
const ITEM_CACHE_TTL_SECONDS = 300;
const CACHE_PATH = '/__store_identity_cache';
const ITEM_CACHE_PATH = '/__item_meta_cache';

function restHeaders(anonKey) {
  return { apikey: anonKey, Authorization: `Bearer ${anonKey}` };
}

async function cachedJson(cache, key, ttl, loader) {
  if (!cache) return loader();
  const hit = await cache.match(key);
  if (hit) {
    try {
      return await hit.json();
    } catch {
      // fall through and refetch
    }
  }
  const value = await loader();
  // Never pin a failure: one transient Supabase error must not make every
  // visitor see a 503 for the whole TTL. `missing` (unconfigured store) is
  // cached too, so an admin finishing setup is visible within a minute.
  if (value && value.status !== 'error') {
    await cache.put(
      key,
      new Response(JSON.stringify(value), {
        headers: { 'content-type': 'application/json', 'cache-control': `max-age=${ttl}` },
      })
    );
  }
  return value;
}

export function siteUrl(env, url) {
  return String(env.SITE_URL || url.origin).replace(/\/+$/, '');
}

/**
 * Result of the identity read:
 *   { status: 'ok', identity, siteUrl }
 *   { status: 'missing', siteUrl }   → store not configured yet
 *   { status: 'error' }              → cannot read the DB (caller answers 503)
 */
export async function loadIdentity(env, url) {
  const supabaseUrl = env.SUPABASE_URL;
  const anonKey = env.SUPABASE_ANON_KEY;
  const base = siteUrl(env, url);
  if (!supabaseUrl || !anonKey) return { status: 'error' };

  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(`${url.origin}${CACHE_PATH}`, { method: 'GET' });

  const cached = await cachedJson(cache, cacheKey, CACHE_TTL_SECONDS, async () => {
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/storefront_content?key=eq.brand&select=content`, {
        headers: restHeaders(anonKey),
      });
      if (!res.ok) return { status: 'error' };
      const rows = await res.json();
      const stored = Array.isArray(rows) && rows[0]?.content ? rows[0].content : null;
      const identity = { ...IDENTITY_SHAPE, ...(stored || {}) };
      if (!String(identity.site_name || '').trim()) return { status: 'missing' };
      return { status: 'ok', identity };
    } catch {
      return { status: 'error' };
    }
  });

  if (!cached) return { status: 'error' };
  return { ...cached, siteUrl: base };
}

async function restSelect(env, path) {
  const supabaseUrl = env.SUPABASE_URL;
  const anonKey = env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return null;
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: restHeaders(anonKey) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Sitemap URLs from the live catalogue: active books, active packs, visible
 * pages. Returns `null` on a failed read so the caller can answer 503.
 */
export async function loadSitemapPaths(env) {
  const [books, packs, pages, authors, publishers] = await Promise.all([
    restSelect(env, 'books?select=id&is_active=eq.true'),
    restSelect(env, 'bundle_offers?select=id&is_active=eq.true'),
    restSelect(env, 'store_pages?select=slug&is_visible=eq.true'),
    restSelect(env, 'authors?select=name_ar'),
    restSelect(env, 'publishers?select=name_ar'),
  ]);
  if (!books || !packs || !pages) return null;

  const paths = [
    { path: '/', priority: '1.0', freq: 'daily' },
    { path: '/catalog', priority: '0.9', freq: 'daily' },
    { path: '/packs', priority: '0.8', freq: 'weekly' },
  ];
  for (const book of books) {
    if (book?.id) paths.push({ path: `/book/${book.id}`, priority: '0.7', freq: 'weekly' });
  }
  for (const pack of packs) {
    if (pack?.id) paths.push({ path: `/pack/${pack.id}`, priority: '0.7', freq: 'weekly' });
  }
  for (const page of pages) {
    if (page?.slug) paths.push({ path: `/pages/${page.slug}`, priority: '0.5', freq: 'monthly' });
  }
  // Author / publisher hubs. A failed directory read must not drop the whole sitemap,
  // so these are best-effort (the select returns null on failure, not an empty list).
  for (const author of Array.isArray(authors) ? authors : []) {
    if (author?.name_ar) {
      paths.push({ path: `/author/${encodeURIComponent(author.name_ar)}`, priority: '0.6', freq: 'weekly' });
    }
  }
  for (const publisher of Array.isArray(publishers) ? publishers : []) {
    if (publisher?.name_ar) {
      paths.push({
        path: `/publisher/${encodeURIComponent(publisher.name_ar)}`,
        priority: '0.6',
        freq: 'weekly',
      });
    }
  }
  return paths;
}

/** One book/pack/page row for per-URL social previews (edge-cached). */
export async function loadItemMeta(env, kind, id) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const base = siteUrl(env, { origin: 'https://edge.local' });
  const cacheKey = new Request(`${base}${ITEM_CACHE_PATH}/${kind}/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
  const read = () => readItemMeta(env, kind, id);
  if (!cache) return read();
  return cachedJson(cache, cacheKey, ITEM_CACHE_TTL_SECONDS, read);
}

/** A failed read must not be mistaken for a missing item (false 404). */
function rowsOrThrow(rows) {
  if (rows === null) throw new Error('metadata read failed');
  return rows;
}

async function readItemMeta(env, kind, id) {
  if (kind === 'book') {
    const rows = await restSelect(
      env,
      `books?select=title_ar,author_ar,cover_image,is_active&id=eq.${encodeURIComponent(id)}`
    );
    const row = rowsOrThrow(rows)[0];
    if (!row || row.is_active === false) return null;
    return {
      title: row.title_ar,
      description: row.author_ar ? `${row.title_ar} — ${row.author_ar}` : row.title_ar,
      image: row.cover_image,
      type: 'book',
    };
  }
  if (kind === 'pack') {
    const rows = await restSelect(
      env,
      `bundle_offers?select=name_ar,cover_image,is_active&id=eq.${encodeURIComponent(id)}`
    );
    const row = rowsOrThrow(rows)[0];
    if (!row || row.is_active === false) return null;
    return { title: row.name_ar, description: row.name_ar, image: row.cover_image, type: 'product' };
  }
  if (kind === 'page') {
    const rows = await restSelect(
      env,
      `store_pages?select=title,meta_description&slug=eq.${encodeURIComponent(id)}&is_visible=eq.true`
    );
    const row = rowsOrThrow(rows)[0];
    if (!row) return null;
    return { title: row.title, description: row.meta_description || row.title, image: '', type: 'article' };
  }
  return null;
}
