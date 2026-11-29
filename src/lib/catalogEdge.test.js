import { describe, expect, it, vi } from 'vitest';
import { handleCatalog } from '../../worker/api/catalog.js';

/**
 * The edge cache is what keeps Supabase egress inside the free tier, so its two promises need
 * to hold: a cache hit must make ZERO upstream calls, and a failed upstream read must never be
 * cached or disguised as an empty list.
 */

function makeCache() {
  const store = new Map();
  return {
    async match(key) {
      return store.get(key.url)?.clone();
    },
    async put(key, response) {
      store.set(key.url, response.clone());
    },
    size: () => store.size,
  };
}

const ENV = { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon' };

function req(path) {
  return new Request(`https://store.test${path}`);
}

describe('worker catalog cache', () => {
  it('serves a repeat read without touching Supabase', async () => {
    const cache = makeCache();
    globalThis.caches = { default: cache };
    const fetchSpy = vi.fn(async () => ({
      ok: true,
      json: async () => [{ id: 'o1', name_ar: 'عرض' }],
    }));
    globalThis.fetch = fetchSpy;

    const first = await handleCatalog(req('/api/catalog/bundles'), ENV, 'bundles');
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual([{ id: 'o1', name_ar: 'عرض' }]);

    const second = await handleCatalog(req('/api/catalog/bundles'), ENV, 'bundles');
    expect(await second.json()).toEqual([{ id: 'o1', name_ar: 'عرض' }]);

    // Two requests, ONE upstream fetch — that ratio is the whole point of this module.
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('returns categories together with their aggregate counts', async () => {
    globalThis.caches = { default: makeCache() };
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('rpc/category_book_counts')) {
        return { ok: true, json: async () => [{ name: 'الفقه', book_count: 12 }] };
      }
      return { ok: true, json: async () => [{ id: 'c1', name_ar: 'الفقه' }] };
    });

    const res = await handleCatalog(req('/api/catalog/categories'), ENV, 'categories');
    expect(await res.json()).toEqual({
      categories: [{ id: 'c1', name_ar: 'الفقه' }],
      counts: [{ name: 'الفقه', book_count: 12 }],
    });
  });

  it('still returns categories when the counts RPC is missing', async () => {
    globalThis.caches = { default: makeCache() };
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('rpc/category_book_counts')) return { ok: false, json: async () => ({}) };
      return { ok: true, json: async () => [{ id: 'c1', name_ar: 'الفقه' }] };
    });

    const res = await handleCatalog(req('/api/catalog/categories'), ENV, 'categories');
    const body = await res.json();
    // Un-migrated DB: categories still load; the client falls back to its own count.
    expect(body.categories).toHaveLength(1);
    expect(body.counts).toEqual([]);
  });

  it('never caches a failed upstream read', async () => {
    const cache = makeCache();
    globalThis.caches = { default: cache };
    globalThis.fetch = vi.fn(async () => ({ ok: false, json: async () => ({}) }));

    const failed = await handleCatalog(req('/api/catalog/bundles'), ENV, 'bundles');
    expect(failed.status).toBe(502);
    // Nothing was written, so the next caller retries instead of inheriting the failure.
    expect(cache.size()).toBe(0);
  });

  it('rejects non-GET methods', async () => {
    globalThis.caches = { default: makeCache() };
    const res = await handleCatalog(
      new Request('https://store.test/api/catalog/bundles', { method: 'POST' }),
      ENV,
      'bundles'
    );
    expect(res.status).toBe(405);
  });

  it('answers 404 for an unknown route', async () => {
    globalThis.caches = { default: makeCache() };
    const res = await handleCatalog(req('/api/catalog/secrets'), ENV, 'secrets');
    expect(res.status).toBe(404);
  });

  it('only forwards allow-listed settings keys', async () => {
    globalThis.caches = { default: makeCache() };
    const fetchSpy = vi.fn(async () => ({ ok: true, json: async () => [] }));
    globalThis.fetch = fetchSpy;

    // Everything except the two allowed keys must be dropped before it reaches PostgREST.
    await handleCatalog(
      req('/api/catalog/settings?keys=show_quantity_default,service_role_key,hidden_edition_specs'),
      ENV,
      'settings'
    );
    const url = String(fetchSpy.mock.calls[0][0]);
    expect(url).toContain('show_quantity_default');
    expect(url).toContain('hidden_edition_specs');
    expect(url).not.toContain('service_role_key');
  });

  it('refuses a settings read with nothing allowed left', async () => {
    globalThis.caches = { default: makeCache() };
    const res = await handleCatalog(req('/api/catalog/settings?keys=service_role_key'), ENV, 'settings');
    expect(res.status).toBe(400);
  });

  it('validates the work id on the editions route', async () => {
    globalThis.caches = { default: makeCache() };
    // A non-UUID must not reach PostgREST, where it could smuggle extra query syntax.
    const bad = await handleCatalog(req('/api/catalog/editions?work=1%20or%20true'), ENV, 'editions');
    expect(bad.status).toBe(400);
  });
});
