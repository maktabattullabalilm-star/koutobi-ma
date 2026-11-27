import { describe, expect, it } from 'vitest';
import { headTags, renderManifest, renderRobots, renderSitemap } from '../../worker/lib/seo.js';
import { IDENTITY_SHAPE } from './identity';

const identity = {
  ...IDENTITY_SHAPE,
  site_name: 'مكتبة النور',
  title_suffix: 'مكتبة النور',
  meta_description: 'كتب عربية وإسلامية مع توصيل لكل المغرب.',
  og_image_url: 'https://cdn.example.com/og.png',
  favicon_url: 'https://cdn.example.com/favicon.png',
  icon_192_url: 'https://cdn.example.com/192.png',
  icon_512_url: 'https://cdn.example.com/512.png',
  maskable_512_url: 'https://cdn.example.com/maskable.png',
  primary_color: '#123456',
  primary_pale: '#eef4f0',
  legal_name: 'مكتبة النور ش.م.م',
  address: '12 شارع محمد الخامس',
  city: 'الرباط',
  opening_hours: 'Mo-Sa 09:00-19:00',
};

describe('edge SEO renderers (backlog 31)', () => {
  it('writes title, social tags, canonical and JSON-LD', () => {
    const { fullTitle, tags } = headTags(identity, {
      title: 'حصن المسلم',
      siteUrl: 'https://shop.ma',
      path: '/book/1',
      image: 'https://cdn.example.com/book.jpg',
    });

    expect(fullTitle).toBe('حصن المسلم | مكتبة النور');
    expect(tags).toContain('<meta property="og:title" content="حصن المسلم | مكتبة النور">');
    expect(tags).toContain('<meta property="og:image" content="https://cdn.example.com/book.jpg">');
    expect(tags).toContain('<link rel="canonical" href="https://shop.ma/book/1">');
    expect(tags).toContain('<link rel="icon" type="image/png" href="https://cdn.example.com/favicon.png">');
    expect(tags).toContain('"@type":"BookStore"');
    expect(tags).toContain('"currenciesAccepted":"MAD"');
    expect(tags).toContain('"addressCountry":"MA"');
  });

  it('warms the Supabase origin before the SPA boots', () => {
    const { tags } = headTags(identity, {
      siteUrl: 'https://shop.ma',
      path: '/',
      preconnect: [{ href: 'https://project.supabase.co', crossorigin: true }],
    });
    expect(tags).toContain('<link rel="preconnect" href="https://project.supabase.co" crossorigin>');
  });

  it('escapes HTML in identity values', () => {
    const { tags } = headTags(
      { ...identity, site_name: '<script>alert(1)</script>' },
      { siteUrl: 'https://shop.ma', path: '/' }
    );
    expect(tags).not.toContain('<script>alert(1)</script>');
    expect(tags).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('renders only the icons the store uploaded', () => {
    const manifest = JSON.parse(renderManifest(identity));
    expect(manifest.name).toBe('مكتبة النور');
    expect(manifest.lang).toBe('ar');
    expect(manifest.dir).toBe('rtl');
    expect(manifest.theme_color).toBe('#123456');
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(['192x192', '512x512', '512x512']);
    expect(manifest.icons[2].purpose).toBe('maskable');

    const empty = JSON.parse(
      renderManifest({ ...identity, icon_192_url: '', icon_512_url: '', maskable_512_url: '' })
    );
    expect(empty.icons).toEqual([]);
  });

  it('points robots at the site sitemap', () => {
    const robots = renderRobots('https://shop.ma');
    expect(robots).toContain('Disallow: /admin');
    expect(robots).toContain('Sitemap: https://shop.ma/sitemap.xml');
  });

  it('renders absolute URLs in the sitemap', () => {
    const xml = renderSitemap(
      [
        { path: '/', priority: '1.0', freq: 'daily' },
        { path: '/book/1', priority: '0.7', freq: 'weekly' },
      ],
      'https://shop.ma'
    );
    expect(xml).toContain('<loc>https://shop.ma/</loc>');
    expect(xml).toContain('<loc>https://shop.ma/book/1</loc>');
    expect(xml).toContain('<changefreq>weekly</changefreq>');
  });
});
