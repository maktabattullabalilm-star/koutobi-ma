/**
 * Shared read cache for identical, anon-readable queries.
 *
 * Two layers:
 * - `dedupe` coalesces reads that start in the same tick (Header, Footer and a page hook all
 *   request categories on mount; without this that is the same query 3×).
 * - `cached` adds a short TTL on top for data that is identical for every visitor and only
 *   changes when an admin edits it. It does NOT serve stale data to a later navigation the
 *   way a long-lived cache would; TTLs are seconds to minutes.
 *
 * Admin writes call `invalidate(prefix)` so a save is visible immediately instead of after
 * the TTL — a cache that hides a fresh edit is worse than no cache.
 */

const inFlight = new Map();

export function dedupe(key, loader) {
  if (inFlight.has(key)) return inFlight.get(key);
  const promise = (async () => {
    try {
      return await loader();
    } finally {
      if (inFlight.get(key) === promise) inFlight.delete(key);
    }
  })();
  inFlight.set(key, promise);
  return promise;
}

const cacheStore = new Map();

export function cached(key, ttlMs, loader) {
  const hit = cacheStore.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.promise;
  const promise = dedupe(key, loader);
  cacheStore.set(key, { at: Date.now(), promise });
  // A failed read must never be cached — the next caller retries.
  promise.catch(() => {
    if (cacheStore.get(key)?.promise === promise) cacheStore.delete(key);
  });
  return promise;
}

/** Drop one cached read, every read sharing a prefix, or the whole cache. */
export function invalidate(prefix = '') {
  if (!prefix) cacheStore.clear();
  else for (const key of [...cacheStore.keys()]) if (key.startsWith(prefix)) cacheStore.delete(key);
}

/** Test seam: current number of cached entries. */
export function cacheSize() {
  return cacheStore.size;
}
