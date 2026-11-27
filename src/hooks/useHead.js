import { useEffect } from 'react';
import { identityTitle } from '../lib/identity';
import { useOptionalStoreIdentity } from './useStoreIdentity';

/**
 * Per-route head manager (backlog 19 + 31). The store name, description, image,
 * colours and icons come from the database identity — there are no bundled
 * defaults. When identity is unavailable the page is inside the storefront gate
 * (error screen), so head values are simply not written.
 */

function upsertMeta(attr, key, content) {
  if (content == null || content === '') return null;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
  return el;
}

function upsertLink(rel, href, extra = {}) {
  if (!href) return null;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
  for (const [key, value] of Object.entries(extra)) el.setAttribute(key, value);
  return el;
}

function upsertJsonLd(id, data) {
  let el = document.head.querySelector(`script[data-store-jsonld="${id}"]`);
  if (!el) {
    el = document.createElement('script');
    el.type = 'application/ld+json';
    el.setAttribute('data-store-jsonld', id);
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
  return el;
}

export function useHead({ title, description, image, path, type = 'website', noindex = false } = {}) {
  const identity = useOptionalStoreIdentity()?.identity;

  useEffect(() => {
    if (!identity) return undefined;
    const prevTitle = document.title;
    const fullTitle = identityTitle(identity, title);
    document.title = fullTitle;

    const created = [];
    const desc = description || identity.meta_description || '';
    const ogImage = image || identity.og_image_url || '';

    created.push(upsertMeta('name', 'description', desc));
    created.push(upsertMeta('property', 'og:title', fullTitle));
    created.push(upsertMeta('property', 'og:description', desc));
    created.push(upsertMeta('property', 'og:type', type));
    created.push(upsertMeta('property', 'og:site_name', identity.site_name));
    created.push(upsertMeta('property', 'og:locale', 'ar_MA'));
    created.push(upsertMeta('name', 'twitter:card', ogImage ? 'summary_large_image' : 'summary'));
    created.push(upsertMeta('name', 'theme-color', identity.primary_color));
    created.push(upsertMeta('name', 'robots', noindex ? 'noindex' : 'index, follow'));

    const origin = window.location.origin;
    const url = origin + (path || window.location.pathname);
    created.push(upsertMeta('property', 'og:url', url));
    if (ogImage) {
      created.push(upsertMeta('property', 'og:image', ogImage));
      created.push(upsertMeta('name', 'twitter:image', ogImage));
    }

    let canonical = document.head.querySelector('link[rel="canonical"]');
    const hadCanonical = !!canonical;
    const prevCanonical = canonical?.getAttribute('href');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', url);

    created.push(upsertLink('icon', identity.favicon_url, { type: 'image/png' }));
    created.push(upsertLink('apple-touch-icon', identity.apple_touch_icon_url));

    const jsonLd = upsertJsonLd('store', {
      '@context': 'https://schema.org',
      '@type': 'BookStore',
      name: identity.site_name,
      description: identity.meta_description,
      url: origin,
      image: identity.og_image_url || undefined,
      telephone: undefined,
      address: identity.address
        ? {
            '@type': 'PostalAddress',
            streetAddress: identity.address,
            addressLocality: identity.city || undefined,
            addressCountry: 'MA',
          }
        : undefined,
      legalName: identity.legal_name || undefined,
      currenciesAccepted: 'MAD',
      paymentAccepted: 'Cash on Delivery',
      inLanguage: 'ar',
      openingHours: identity.opening_hours || undefined,
    });

    return () => {
      document.title = prevTitle;
      for (const el of created) el?.remove();
      jsonLd?.remove();
      if (hadCanonical && prevCanonical) canonical.setAttribute('href', prevCanonical);
      else if (!hadCanonical) canonical.remove();
    };
  }, [identity, title, description, image, path, type, noindex]);
}
