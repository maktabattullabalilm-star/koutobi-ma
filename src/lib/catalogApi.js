/**
 * Reads of the public catalogue, fetched through the Worker's edge cache.
 *
 * These are the reads that used to hit Supabase directly from every visitor's browser. They
 * are anon-identical — the same JSON for everyone — so they now go through `/api/catalog/*`,
 * where the Worker serves them from the Cache API (`worker/api/catalog.js`). Supabase then
 * sees roughly one fetch per colo per TTL instead of one per visitor, which is what keeps the
 * 5 GB free-tier egress from being the site's ceiling.
 *
 * Failures are thrown, never disguised as an empty list: the storefront shows its reload
 * screen rather than pretending the catalogue is empty.
 */

const TIMEOUT_MS = 15000;

async function readJson(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(path, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`catalog ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function fetchCategories() {
  return readJson('/api/catalog/categories');
}

/** The unfiltered catalogue — the single biggest read on the site. */
export function fetchBooks() {
  return readJson('/api/catalog/books');
}

export function fetchBundles() {
  return readJson('/api/catalog/bundles');
}

export function fetchVisiblePages() {
  return readJson('/api/catalog/pages');
}

export function fetchStorefrontContent() {
  return readJson('/api/catalog/content');
}

/** Only these keys are accepted by the Worker, so the allow-list lives on both sides. */
export function fetchSettings(keys) {
  return readJson(`/api/catalog/settings?keys=${encodeURIComponent(keys.join(','))}`);
}

export function fetchWorkEditions(workId) {
  return readJson(`/api/catalog/editions?work=${encodeURIComponent(workId)}`);
}

export function fetchWorkEditionCounts() {
  return readJson('/api/catalog/counts');
}
