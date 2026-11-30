import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSitemapPaths } from '../../worker/lib/identity.js';

const ENV = { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon' };

/** Serve each Supabase REST path from a small table map; anything else fails. */
function serve(tables) {
  globalThis.fetch = vi.fn(async (url) => {
    const path = String(url).split('/rest/v1/')[1] || '';
    const table = path.split('?')[0];
    if (!(table in tables)) return { ok: false, json: async () => null };
    return { ok: true, json: async () => tables[table] };
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('loadSitemapPaths author & publisher hubs', () => {
  it('lists encoded author and publisher hub URLs', async () => {
    serve({
      books: [{ id: 'b1' }],
      bundle_offers: [],
      store_pages: [],
      authors: [{ name_ar: 'ابن قيم الجوزية' }],
      publishers: [{ name_ar: 'دار ابن حزم' }],
    });
    const paths = await loadSitemapPaths(ENV);
    const urls = paths.map((entry) => entry.path);
    expect(urls).toContain(`/author/${encodeURIComponent('ابن قيم الجوزية')}`);
    expect(urls).toContain(`/publisher/${encodeURIComponent('دار ابن حزم')}`);
    expect(urls).toContain('/book/b1');
  });

  it('still returns the core sitemap when the directory read fails', async () => {
    serve({
      books: [{ id: 'b1' }],
      bundle_offers: [],
      store_pages: [],
      // authors / publishers absent → their reads fail (null), which must not drop the rest
    });
    const paths = await loadSitemapPaths(ENV);
    expect(paths.some((entry) => entry.path === '/catalog')).toBe(true);
    expect(paths.some((entry) => entry.path === '/book/b1')).toBe(true);
    expect(paths.some((entry) => entry.path.startsWith('/author/'))).toBe(false);
  });

  it('returns null when a core catalogue read fails (caller answers 503)', async () => {
    serve({ bundle_offers: [], store_pages: [] });
    await expect(loadSitemapPaths(ENV)).resolves.toBeNull();
  });
});
