import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useBooks, useBundles, useCategories, useWorkEditionCounts } from '../hooks/useCatalog';
import { useHead } from '../hooks/useHead';
import { generalInquiryLink } from '../lib/whatsapp';
import { useSiteContact } from '../hooks/useSiteContact';
import { useStorefrontContent } from '../hooks/useStorefrontContent';
import { useBooksPerRow } from '../hooks/useBooksPerRow';
import { booksGridClass, booksGridSizes } from '../lib/booksGrid';
import { normalizeHeroSlides } from '../lib/hero';
import HeroCarousel from '../components/HeroCarousel';
import ProductCard from '../components/ProductCard';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  IconBook,
  IconCart,
  IconCash,
  IconCheck,
  IconHeadset,
  IconHeart,
  IconShield,
  IconStar,
  IconTruck,
  IconWhatsApp,
} from '../components/icons';

const CATEGORY_STYLE = {
  'العقيدة والتوحيد': 'bg-emerald-100 text-emerald-700',
  'التفسير وعلوم القرآن': 'bg-teal-100 text-teal-700',
  'الفقه وأصوله': 'bg-indigo-100 text-indigo-700',
  'الحديث وعلومه': 'bg-amber-100 text-amber-700',
  'الرقائق والأخلاق': 'bg-rose-100 text-rose-700',
  'الأذكار والأدعية': 'bg-sky-100 text-sky-700',
};
const CATEGORY_ICON = {
  'العقيدة والتوحيد': IconShield,
  'التفسير وعلوم القرآن': IconBook,
  'الفقه وأصوله': IconCash,
  'الحديث وعلومه': IconStar,
  'الرقائق والأخلاق': IconHeart,
  'الأذكار والأدعية': IconHeadset,
};

/**
 * The home grid is capped at two rows: 4 cards on mobile (2 cols),
 * 6 on tablet (3 cols) and 12 on desktop (6 cols).
 */
const HOME_CATEGORY_LIMIT = 12;
const homeCategoryVisibility = (index) => {
  if (index < 4) return '';
  if (index < 6) return 'hidden sm:block';
  if (index < HOME_CATEGORY_LIMIT) return 'hidden lg:block';
  return 'hidden';
};

/**
 * Cold-load placeholder. The storefront used to swap a single line of text for
 * the whole page once the boot reads resolved, which moved the header, hero and
 * footer (~0.85 CLS in the wild). These blocks reserve the geometry of the
 * above-the-fold sections so the real content replaces them in place.
 */
function HomeSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="container-x flex min-h-[90rem] flex-col py-12 sm:min-h-[52rem] sm:py-16 lg:min-h-[34rem]"
    >
      <span className="sr-only">جارٍ التحميل…</span>
      <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
        <div className="space-y-4">
          <div className="skeleton h-6 w-24 rounded-full" />
          <div className="skeleton h-9 w-3/4" />
          <div className="skeleton h-4 w-full" />
          <div className="skeleton h-4 w-5/6" />
          <div className="flex gap-3 pt-2">
            <div className="skeleton h-11 w-32" />
            <div className="skeleton h-11 w-28" />
          </div>
        </div>
        <div className="mx-auto grid w-full max-w-[470px] grid-cols-3 gap-2.5 sm:gap-3">
          {[0, 1, 2].map((slot) => (
            <div key={slot} className="skeleton aspect-[680/960] w-full rounded-card" />
          ))}
        </div>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-3 pt-10 sm:grid-cols-3 lg:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((slot) => (
          <div key={slot} className="skeleton h-28 rounded-card" />
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  useHead({ path: '/' });
  const { whatsapp } = useSiteContact();
  const savedContent = useStorefrontContent();
  const section = (key) => savedContent?.[key];
  const hero = section('home_hero');
  // Memoized: a fresh array each render defeated HeroCarousel's memo and made
  // the full sort (with a Date allocation per comparison) run on every render.
  const heroSlides = useMemo(() => normalizeHeroSlides(hero?.content), [hero]);
  const categoriesCopy = section('home_categories');
  const newestCopy = section('home_newest');
  const featuredCopy = section('home_featured');
  const how = section('home_how');
  const features = section('home_features');
  const testimonials = section('home_testimonials');
  const reviews = (testimonials?.content.items || []).filter((t) => String(t.text || '').trim());
  const cta = section('home_cta');
  const { books, error: booksError } = useBooks();
  const { bundles } = useBundles();
  const { categories: rawCategories, error: catsError } = useCategories();
  const editionCounts = useWorkEditionCounts();
  const categories = useMemo(() => rawCategories.filter((c) => (c.depth || 0) === 0), [rawCategories]);
  const error = booksError || catsError;

  const booksPerRow = useBooksPerRow();
  const gridClass = booksGridClass(booksPerRow);
  const gridSizes = booksGridSizes(booksPerRow);
  const featured = useMemo(() => books.filter((b) => b.is_featured).slice(0, 8), [books]);
  const newest = useMemo(
    () =>
      [...books]
        .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
        .slice(0, booksPerRow),
    [books, booksPerRow]
  );

  if (!savedContent) return <HomeSkeleton />;

  return (
    <div>
      {/* ================= HERO ================= */}
      {hero?.visible && <HeroCarousel slides={heroSlides} books={books} />}

      {error && (
        <div className="container-x mt-4 rounded-md bg-rose-50 px-4 py-2 text-sm text-danger">{error}</div>
      )}

      {/* ================= CATEGORIES ================= */}
      {categoriesCopy?.visible && (
        <section className="container-x py-12">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <h2 dir="auto" className="section-title mb-1!">
                {categoriesCopy.content.title}
              </h2>
              <p dir="auto" className="text-sm text-soft">
                {categoriesCopy.content.description}
              </p>
            </div>
            <Link
              to="/catalog"
              className="hidden text-sm font-semibold text-brand hover:text-brand-dark sm:block"
            >
              {categoriesCopy.content.link_label}
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.slice(0, HOME_CATEGORY_LIMIT).map((c, index) => {
              const Icon = CATEGORY_ICON[c.name] || IconBook;
              const style = CATEGORY_STYLE[c.name] || 'bg-brand-pale text-brand';
              return (
                <Link
                  key={c.name}
                  to={`/catalog?category=${encodeURIComponent(c.name)}`}
                  className={`group ${homeCategoryVisibility(index)}`}
                >
                  <Card className="flex flex-col items-center gap-3 border-line/60 p-5 text-center transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-lift">
                    <span className={`flex h-12 w-12 items-center justify-center rounded-full ${style}`}>
                      <Icon width={24} height={24} />
                    </span>
                    {/* Category names range from «الفقه» to «السيرة والشمائل المحمدية».
                        Clamping and reserving two lines keeps all six tiles the same height. */}
                    <bdi
                      dir="auto"
                      className="line-clamp-2 min-h-10 text-sm font-semibold text-ink group-hover:text-brand"
                    >
                      {c.name}
                    </bdi>
                    <span className="text-xs text-soft">
                      <bdi dir="ltr" className="tabular-nums">
                        {c.totalCount ?? c.count}
                      </bdi>{' '}
                      كتب
                    </span>
                  </Card>
                </Link>
              );
            })}
          </div>
          {categories.length > 4 && (
            <div className="mt-5 text-center">
              <Link
                to="/catalog"
                className="inline-flex items-center gap-1 rounded-full bg-brand-pale px-4 py-2 text-sm font-semibold text-brand transition hover:bg-brand hover:text-white"
              >
                عرض كل التصنيفات ←
              </Link>
            </div>
          )}
        </section>
      )}

      {/* ================= NEW RELEASES ================= */}
      {newestCopy?.visible && (
        <section className="bg-brand-pale py-12">
          <div className="container-x">
            <div className="mb-6 flex items-end justify-between">
              <div>
                <h2 dir="auto" className="section-title mb-1!">
                  {newestCopy.content.title}
                </h2>
                <p dir="auto" className="text-sm text-soft">
                  {newestCopy.content.description}
                </p>
              </div>
              <Link to="/catalog" className="text-sm font-semibold text-brand hover:text-brand-dark">
                {newestCopy.content.link_label}
              </Link>
            </div>
            <div className={gridClass}>
              {newest.map((b) => (
                <ProductCard key={b.id} book={b} sizes={gridSizes} editionCount={editionCounts[b.work_id]} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ================= FEATURED ================= */}
      {featuredCopy?.visible && (
        <section className="container-x py-12">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <h2 dir="auto" className="section-title mb-1!">
                {featuredCopy.content.title}
              </h2>
              <p dir="auto" className="text-sm text-soft">
                {featuredCopy.content.description}
              </p>
            </div>
            <Link to="/catalog" className="text-sm font-semibold text-brand hover:text-brand-dark">
              {featuredCopy.content.link_label}
            </Link>
          </div>
          <div className={gridClass}>
            {featured.map((b) => (
              <ProductCard key={b.id} book={b} sizes={gridSizes} editionCount={editionCounts[b.work_id]} />
            ))}
          </div>
        </section>
      )}

      {/* ================= BUNDLES ================= */}
      {bundles.length > 0 && (
        <section className="container-x py-12">
          <div className="mb-6 flex items-end justify-between">
            <h2 className="section-title mb-1!">الباقات</h2>
            <Link to="/packs" className="text-sm font-semibold text-brand hover:text-brand-dark">
              عرض كل الباقات ←
            </Link>
          </div>
          <div className={gridClass}>
            {bundles.slice(0, booksPerRow).map((bundle) => (
              <ProductCard key={bundle.id} book={bundle} sizes={gridSizes} />
            ))}
          </div>
        </section>
      )}

      {/* ================= HOW IT WORKS ================= */}
      {how?.visible && (
        <section id="how" className="container-x scroll-mt-24 pb-4">
          <div className="rounded-2xl border border-line/70 bg-white p-8 shadow-card sm:p-10">
            <div className="text-center">
              <h2 dir="auto" className="text-2xl font-bold text-ink sm:text-3xl">
                {how.content.title}
              </h2>
              <p dir="auto" className="mx-auto mt-2 max-w-lg text-sm text-soft">
                {how.content.description}
              </p>
            </div>
            <div className="mt-10 grid gap-6 sm:grid-cols-3">
              {how.content.items.map((s, i) => {
                const StepIcon = [IconCart, IconHeadset, IconTruck][i % 3];
                return (
                  <Card key={`${s.title}-${i}`} className="relative border-line p-6 text-center">
                    {i < 2 && (
                      <span className="absolute -end-3 top-1/2 hidden -translate-y-1/2 text-2xl text-line sm:block">
                        ←
                      </span>
                    )}
                    <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-light text-brand">
                      <StepIcon width={24} height={24} />
                    </span>
                    <span className="mt-3 block text-xs font-bold text-brand">الخطوة {i + 1}</span>
                    <h3 dir="auto" className="mt-1 text-lg font-bold text-ink">
                      {s.title}
                    </h3>
                    <p dir="auto" className="mt-1.5 text-sm leading-6 text-soft">
                      {s.description}
                    </p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ================= FEATURES ================= */}
      {features?.visible && (
        <section className="container-x py-12">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {features.content.items.map((f, index) => {
              const FeatureIcon = [IconCash, IconTruck, IconHeart, IconHeadset][index % 4];
              return (
                <Card key={`${f.title}-${index}`} className="flex-row items-center gap-3 border-line/60 p-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-light text-brand">
                    <FeatureIcon width={24} height={24} />
                  </span>
                  {/* Two-line cap: a longer description would make this tile taller than the
                      rest of the row. */}
                  <div className="min-w-0">
                    <div dir="auto" className="line-clamp-1 text-sm font-bold text-ink">
                      {f.title}
                    </div>
                    <div dir="auto" className="line-clamp-2 text-xs text-soft">
                      {f.description}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* ================= TESTIMONIALS ================= */}
      {testimonials?.visible && reviews.length > 0 && (
        <section className="bg-brand-pale py-12">
          <div className="container-x">
            {testimonials.content.title && (
              <h2 className="section-title text-center">{testimonials.content.title}</h2>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              {reviews.map((t, index) => {
                const rating = Math.min(5, Math.max(0, Number(t.rating) || 0));
                const verified = t.verified === true || t.verified === 'true';
                return (
                  <Card key={`${t.name || 'review'}-${index}`} className="border-line/60 p-5">
                    {rating > 0 && (
                      <div role="img" className="flex gap-0.5 text-amber-400" aria-label={`${rating} من 5`}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <IconStar key={i} filled={i < rating} width={15} height={15} />
                        ))}
                      </div>
                    )}
                    {/* 4 lines max and the same 4 lines reserved: `clamp-4` alone caps the
                        maximum, so a one-line review would still leave a short card. */}
                    <blockquote
                      dir="auto"
                      className="clamp-4 mt-3 min-h-28 flex-1 text-sm leading-7 text-ink"
                    >
                      «{t.text}»
                    </blockquote>
                    <figcaption className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm">
                      {t.name && (
                        <span dir="auto" className="font-bold text-brand">
                          {t.name}
                        </span>
                      )}
                      {verified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                          <IconCheck width={13} height={13} /> شراء موثّق
                        </span>
                      )}
                    </figcaption>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ================= BOTTOM CTA ================= */}
      {cta?.visible && (
        <section className="container-x py-14">
          <div className="rounded-2xl bg-linear-to-bl from-brand-dark to-brand p-8 text-center text-white sm:p-12">
            <h2 dir="auto" className="text-2xl font-bold sm:text-3xl">
              {cta.content.title}
            </h2>
            <p dir="auto" className="mx-auto mt-2 max-w-md text-sm text-white/85">
              {cta.content.description}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button
                asChild
                size="lg"
                className="bg-amber-400 px-6 py-3 text-sm font-bold text-brand-dark hover:bg-amber-300"
              >
                <Link to="/catalog">{cta.content.shop_label || 'تصفّح المكتبة'}</Link>
              </Button>
              {cta.content.whatsapp_label && whatsapp && (
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-white/30 bg-transparent px-6 py-3 text-sm font-semibold text-white hover:bg-white/10 hover:text-white"
                >
                  <a href={generalInquiryLink('book', whatsapp)} target="_blank" rel="noreferrer noopener">
                    <IconWhatsApp /> {cta.content.whatsapp_label}
                  </a>
                </Button>
              )}
            </div>
            <p className="mt-5 text-xs text-white/70">{cta.content.note}</p>
          </div>
        </section>
      )}
    </div>
  );
}
