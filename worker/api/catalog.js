/**
 * Public catalogue reads, cached at the edge.
 *
 * Every storefront read is anon-identical: the same JSON for every visitor, changing only when
 * an admin edits. Today each visitor's browser queries Supabase directly, so the full
 * catalogue (475 books, 257 KB) is transferred once per visitor — 91% of the site's Supabase
 * egress, which is the tightest free-tier limit we have.
 *
 * Putting a Cache API layer in front of those reads means Supabase serves roughly
 * `1 fetch per colo per TTL` instead of `1 fetch per visitor`.
 *
 *   GET /api/catalog/categories
 *   GET /api/catalog/bundles
 *   GET /api/catalog/pages
 *   GET /api/catalog/content
 *   GET /api/catalog/settings?keys=a,b
 *
 * The browser talks to the same origin it already uses, so there is no CORS work and the
 * anon key never leaves the edge.
 */

/** Everything here changes only on an admin edit; a minute of staleness is acceptable. */
const TTL_SECONDS = 60;

/** Allow-listed reads. A client can never make the Worker fetch an arbitrary path. */
const ROUTES = {
  categories: {
    path: 'categories?select=id,name_ar,slug,parent_id,sort&order=sort.asc',
    ttl: TTL_SECONDS,
  },
  bundles: {
    path: 'bundle_offers?select=*,bundle_offer_books(book_id,books(title_ar,author_ar,cover_image,stock_qty,price,category,categories))&is_active=eq.true&order=is_featured.desc,created_at.desc',
    ttl: TTL_SECONDS,
  },
  pages: {
    path: 'store_pages?select=slug,title&is_visible=eq.true&order=title.asc',
    ttl: TTL_SECONDS,
  },
  content: {
    path: 'storefront_content?select=key,content,visible',
    ttl: TTL_SECONDS,
  },
  counts: {
    path: null,
    ttl: TTL_SECONDS,
  },
  editions: {
    path: null,
    ttl: TTL_SECONDS,
  },
  books: {
    path: null,
    ttl: TTL_SECONDS,
  },
};

/**
 * The card projection. Must stay in step with BOOK_CARD_FIELDS in src/lib/api.js — the
 * storefront renders exactly these and the client falls back to a direct read on failure.
 */
const BOOK_FIELDS = [
  'id',
  'title_ar',
  'subtitle_ar',
  'author_ar',
  'category',
  'categories',
  'publisher_ar',
  'work_id',
  'price',
  'old_price',
  'cover_image',
  'stock_qty',
  'is_out_of_stock',
  'is_new',
  'is_featured',
  'created_at',
  'updated_at',
].join(',');

function restHeaders(env) {
  const key = env.SUPABASE_ANON_KEY;
  return { apikey: key, Authorization: `Bearer ${key}` };
}

function cacheKeyFor(origin, pathname, search) {
  // The query string matters only for `settings`; include it so keys cannot collide.
  return new Request(`${origin}/__catalog_cache${pathname}${search || ''}`, { method: 'GET' });
}

async function readThrough(cache, key, ttl, loader) {
  if (cache) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }

  const upstream = await loader();
  if (!upstream) {
    // A failed Supabase read must not be cached, and must not be disguised as an empty list.
    return new Response(JSON.stringify({ error: 'upstream' }), {
      status: 502,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  }

  const body = JSON.stringify(upstream);
  const response = new Response(body, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${ttl}, stale-while-revalidate=${ttl}`,
    },
  });
  if (cache) await cache.put(key, response.clone());
  return response;
}

/**
 * @param {Request} request
 * @param {object} env
 * @param {string} kind  one of the ROUTES keys
 */
export async function handleCatalog(request, env, kind) {
  if (request.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  const supabaseUrl = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  const anonKey = env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return Response.json({ error: 'not configured' }, { status: 503 });
  }

  const url = new URL(request.url);
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = cacheKeyFor(url.origin, `/${kind}`, url.search);

  // Book-page settings: allow-listed keys only, so a caller cannot enumerate app_settings.
  // This list must cover every key the storefront actually reads — a missing key here makes
  // the whole read fail (the Worker answers 400), which blanks the storefront.
  if (kind === 'settings') {
    const allowed = new Set([
      'show_quantity_default',
      'hidden_edition_specs',
      'books_per_row',
      'phone_number',
      'whatsapp_number',
    ]);
    const requested = String(url.searchParams.get('keys') || '')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => allowed.has(value));
    if (!requested.length) {
      return Response.json({ error: 'no allowed keys' }, { status: 400 });
    }
    const inList = requested.map((value) => encodeURIComponent(value)).join(',');
    const path = `app_settings?select=key,value&key=in.(${inList})`;
    return readThrough(cache, key, TTL_SECONDS, async () => {
      try {
        const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: restHeaders(env) });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    });
  }

  const route = ROUTES[kind];
  if (!route) return Response.json({ error: 'Not found' }, { status: 404 });

  if (kind === 'counts') {
    return readThrough(cache, key, route.ttl, async () => {
      try {
        const res = await fetch(`${supabaseUrl}/rest/v1/rpc/work_edition_counts`, {
          method: 'POST',
          headers: { ...restHeaders(env), 'content-type': 'application/json' },
          body: '{}',
        });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    });
  }

  // Sibling editions of one work. The id is validated as a UUID so a caller cannot
  // smuggle extra PostgREST syntax through the query string.
  if (kind === 'editions') {
    const workId = String(url.searchParams.get('work') || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workId)) {
      return Response.json({ error: 'bad work id' }, { status: 400 });
    }
    const fields = [
      'id',
      'title_ar',
      'subtitle_ar',
      'author_ar',
      'category',
      'categories',
      'publisher_ar',
      'work_id',
      'price',
      'old_price',
      'cover_image',
      'stock_qty',
      'is_out_of_stock',
      'is_new',
      'is_featured',
      'pages',
      'edition_ar',
    ].join(',');
    const path = `books?select=${fields}&work_id=eq.${workId}&is_active=eq.true&order=price.asc`;
    return readThrough(cache, key, route.ttl, async () => {
      try {
        const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: restHeaders(env) });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    });
  }

  // Categories AND their book counts in one cached payload. The count used to cost a second
  // full scan of the books table from the browser; it is now an aggregate RPC run here, once
  // per colo per TTL. If the RPC is absent (un-migrated DB) counts are omitted and the client
  // falls back to its own count.
  if (kind === 'categories') {
    return readThrough(cache, key, route.ttl, async () => {
      try {
        const [catsRes, countsRes] = await Promise.all([
          fetch(`${supabaseUrl}/rest/v1/${route.path}`, { headers: restHeaders(env) }),
          fetch(`${supabaseUrl}/rest/v1/rpc/category_book_counts`, {
            method: 'POST',
            headers: { ...restHeaders(env), 'content-type': 'application/json' },
            body: '{}',
          }),
        ]);
        if (!catsRes.ok) return null;
        const categories = await catsRes.json();
        const counts = countsRes.ok ? await countsRes.json() : [];
        return { categories, counts: Array.isArray(counts) ? counts : [] };
      } catch {
        return null;
      }
    });
  }

  // The catalogue itself: 91% of this site's Supabase egress. Only the unfiltered, default
  // sort is proxied — search and category scoping stay on the direct path so their result
  // sets are never confused with the cached full list.
  if (kind === 'books') {
    const path = `books?select=${BOOK_FIELDS}&is_active=eq.true&order=created_at.desc&limit=1000`;
    return readThrough(cache, key, route.ttl, async () => {
      try {
        const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: restHeaders(env) });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    });
  }

  return readThrough(cache, key, route.ttl, async () => {
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/${route.path}`, { headers: restHeaders(env) });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  });
}
