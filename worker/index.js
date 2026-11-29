import { handleUploadImage } from './api/upload-image.js';
import { handleDeleteImage } from './api/delete-image.js';
import { handleCoverSource } from './api/cover-source.js';
import { handleCoverVariants } from './api/cover-variants.js';
import { handleCloudflareUsage } from './api/cloudflare-usage.js';
import { handleSupabaseUsage } from './api/supabase-usage.js';
import { handleCatalog } from './api/catalog.js';
import { loadIdentity, loadItemMeta, loadSitemapPaths, siteUrl } from './lib/identity.js';
import { errorResponse, renderManifest, renderRobots, renderSitemap, rewriteHtml } from './lib/seo.js';

/**
 * Cloudflare Worker entry point.
 *
 * Two jobs:
 *  1. `/api/*` — existing admin/upload endpoints.
 *  2. Store identity at the edge (backlog 31): inject the database brand into
 *     the HTML shell and generate `manifest.webmanifest`, `robots.txt` and
 *     `sitemap.xml`, so crawlers and social previews see the real store.
 *
 * Every other request is served straight from the static assets. A failed
 * identity read answers 503 — never a page with another store's branding.
 */
const API_ROUTES = {
  '/api/upload-image': handleUploadImage,
  '/api/delete-image': handleDeleteImage,
  '/api/cover-source': handleCoverSource,
  '/api/cover-variants': handleCoverVariants,
  '/api/cloudflare-usage': handleCloudflareUsage,
  '/api/supabase-usage': handleSupabaseUsage,
};

const CACHE = { 'cache-control': 'public, max-age=60' };

/** Warm the Supabase origin while the browser is still downloading the SPA. */
function preconnectTargets(env) {
  const raw = String(env.SUPABASE_URL || '');
  if (!/^https:\/\//.test(raw)) return [];
  try {
    return [{ href: new URL(raw).origin, crossorigin: true }];
  } catch {
    return [];
  }
}

function generated(body, contentType) {
  return new Response(body, { headers: { 'content-type': contentType, ...CACHE } });
}

async function resolveItem(env, pathname) {
  const match = pathname.match(/^\/(book|pack)\/([^/]+)\/?$/);
  if (match) return loadItemMeta(env, match[1], decodeURIComponent(match[2]));
  const page = pathname.match(/^\/pages\/([^/]+)\/?$/);
  if (page) return loadItemMeta(env, 'page', decodeURIComponent(page[1]));
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      // Public catalogue reads served through the edge cache: the same JSON for every
      // visitor, so Supabase sees one fetch per colo per TTL instead of one per visitor.
      const catalog = pathname.match(/^\/api\/catalog\/([a-z]+)$/);
      if (catalog) return handleCatalog(request, env, catalog[1]);

      const handler = API_ROUTES[pathname];
      if (handler) return handler(request, env);
      return Response.json({ error: 'Not found' }, { status: 404 });
    }

    // ---------- generated SEO files ----------
    if (pathname === '/robots.txt') {
      return generated(renderRobots(siteUrl(env, url)), 'text/plain; charset=utf-8');
    }

    if (pathname === '/manifest.webmanifest') {
      const loaded = await loadIdentity(env, url);
      if (loaded.status === 'error') return errorResponse(503);
      if (loaded.status === 'missing') {
        return generated(
          JSON.stringify({ lang: 'ar', dir: 'rtl', start_url: '/', scope: '/', icons: [] }),
          'application/manifest+json'
        );
      }
      return generated(renderManifest(loaded.identity), 'application/manifest+json');
    }

    if (pathname === '/sitemap.xml') {
      const paths = await loadSitemapPaths(env);
      if (!paths) return errorResponse(503);
      return generated(renderSitemap(paths, siteUrl(env, url)), 'application/xml; charset=utf-8');
    }

    // ---------- documents ----------
    const asset = await env.ASSETS.fetch(request);
    const type = asset.headers.get('content-type') || '';
    if (!type.includes('text/html')) return asset;

    const loaded = await loadIdentity(env, url);
    // Unreadable DB → 503 (no wrong-brand page). Not configured → neutral shell,
    // the SPA shows the "store not configured" screen.
    if (loaded.status === 'error') return errorResponse(503);
    if (loaded.status === 'missing') return asset;

    // A confirmed missing book/pack/page gets a real 404 status while the SPA
    // still renders its own not-found UI. A failed DB read is NOT a 404.
    let item = null;
    let itemMissing = false;
    if (/^\/(book|pack|pages)\/[^/]+\/?$/.test(pathname)) {
      try {
        item = await resolveItem(env, pathname);
        itemMissing = !item;
      } catch {
        // leave itemMissing false — never report a false 404 during an outage
      }
    }

    const html = rewriteHtml(asset.clone(), {
      identity: loaded.identity,
      siteUrl: loaded.siteUrl,
      preconnect: preconnectTargets(env),
      path: pathname,
      title: item?.title,
      description: item?.description,
      image: item?.image,
      type: item?.type || 'website',
    });
    if (itemMissing) return new Response(html.body, { status: 404, headers: html.headers });
    return html;
  },
};
