/* global HTMLRewriter */
/**
 * SEO rendering at the edge (backlog 31).
 *
 * Crawlers and social apps do not run the SPA, so the Worker writes the real
 * store identity into the initial HTML, manifest, robots and sitemap.
 * All functions are pure (except `rewriteHtml`, which uses HTMLRewriter).
 */

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const jsonScript = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

export function pageTitle(identity, title) {
  const suffix = String(identity.title_suffix || '').trim();
  const site = String(identity.site_name || '').trim();
  if (!title) return site;
  return suffix ? `${title} | ${suffix}` : `${title} | ${site}`;
}

export function headTags(
  identity,
  { title, description, image, type = 'website', siteUrl, path, preconnect = [] }
) {
  const fullTitle = pageTitle(identity, title);
  const desc = description || identity.meta_description || '';
  const ogImage = image || identity.og_image_url || '';
  const url = `${siteUrl}${path}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BookStore',
    name: identity.site_name,
    description: identity.meta_description || undefined,
    url: siteUrl,
    image: identity.og_image_url || undefined,
    currenciesAccepted: 'MAD',
    paymentAccepted: 'Cash on Delivery',
    inLanguage: 'ar',
    legalName: identity.legal_name || undefined,
    telephone: identity.phone || undefined,
    openingHours: identity.opening_hours || undefined,
    address: identity.address
      ? {
          '@type': 'PostalAddress',
          streetAddress: identity.address,
          addressLocality: identity.city || undefined,
          addressCountry: 'MA',
        }
      : undefined,
  };

  const tags = [
    // Warm the origins the SPA will call before its JS finishes downloading.
    ...preconnect.map(
      ({ href, crossorigin }) =>
        `<link rel="preconnect" href="${escapeHtml(href)}"${crossorigin ? ' crossorigin' : ''}>`
    ),
    `<meta name="description" content="${escapeHtml(desc)}">`,
    `<meta property="og:type" content="${escapeHtml(type)}">`,
    `<meta property="og:site_name" content="${escapeHtml(identity.site_name)}">`,
    `<meta property="og:title" content="${escapeHtml(fullTitle)}">`,
    `<meta property="og:description" content="${escapeHtml(desc)}">`,
    `<meta property="og:url" content="${escapeHtml(url)}">`,
    `<meta property="og:locale" content="ar_MA">`,
    `<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">`,
    ogImage && `<meta property="og:image" content="${escapeHtml(ogImage)}">`,
    ogImage && `<meta name="twitter:image" content="${escapeHtml(ogImage)}">`,
    `<link rel="canonical" href="${escapeHtml(url)}">`,
    identity.favicon_url && `<link rel="icon" type="image/png" href="${escapeHtml(identity.favicon_url)}">`,
    identity.apple_touch_icon_url &&
      `<link rel="apple-touch-icon" href="${escapeHtml(identity.apple_touch_icon_url)}">`,
    `<script type="application/ld+json">${jsonScript(jsonLd)}</script>`,
  ]
    .filter(Boolean)
    .join('\n');

  return { fullTitle, tags };
}

export function renderManifest(identity) {
  const icons = [
    identity.icon_192_url && {
      src: identity.icon_192_url,
      sizes: '192x192',
      type: 'image/png',
    },
    identity.icon_512_url && {
      src: identity.icon_512_url,
      sizes: '512x512',
      type: 'image/png',
    },
    identity.maskable_512_url && {
      src: identity.maskable_512_url,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ].filter(Boolean);

  return JSON.stringify(
    {
      name: identity.site_name,
      short_name: String(identity.logo_name || identity.site_name || '').slice(0, 12),
      description: identity.meta_description,
      lang: 'ar',
      dir: 'rtl',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: identity.primary_pale,
      theme_color: identity.primary_color,
      icons,
    },
    null,
    2
  );
}

export function renderRobots(siteUrl) {
  return `User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin/

Sitemap: ${siteUrl}/sitemap.xml
`;
}

export function renderSitemap(paths, siteUrl) {
  const urls = paths
    .map(
      (entry) =>
        `  <url><loc>${escapeHtml(siteUrl + entry.path)}</loc><changefreq>${entry.freq}</changefreq><priority>${entry.priority}</priority></url>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

const ERROR_PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>الخدمة غير متاحة مؤقتاً</title>
  </head>
  <body style="font-family:system-ui,sans-serif;background:#f7f7f7;margin:0">
    <main style="max-width:32rem;margin:15vh auto;padding:2rem;background:#fff;border-radius:1rem;text-align:center">
      <h1 style="font-size:1.25rem;color:#111">تعذّر تحميل معلومات المتجر</h1>
      <p style="color:#555;line-height:1.8">الخدمة غير متاحة مؤقتاً. تحقّق من الإنترنت ثم أعد تحميل الصفحة.</p>
    </main>
  </body>
</html>`;

/** Generic 503 page: never branded, never another store's identity. */
export function errorResponse(status = 503) {
  return new Response(ERROR_PAGE, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'retry-after': '60', 'cache-control': 'no-store' },
  });
}

/** Inject the identity into the SPA shell before it reaches the client. */
export function rewriteHtml(
  response,
  { identity, title, description, image, type, siteUrl, path, preconnect }
) {
  const { fullTitle, tags } = headTags(identity, {
    title,
    description,
    image,
    type,
    siteUrl,
    path,
    preconnect,
  });

  return new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(fullTitle);
      },
    })
    .on('meta[name="theme-color"]', {
      element(el) {
        el.setAttribute('content', identity.primary_color || '#35724e');
      },
    })
    .on('head', {
      element(el) {
        el.append(tags, { html: true });
      },
    })
    .transform(response);
}
