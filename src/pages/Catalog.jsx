import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBooks, useBundles, useCategories, useWorkEditionCounts } from '../hooks/useCatalog';
import { useHead } from '../hooks/useHead';
import { categoryPath, categoryScopeNames } from '../lib/catalog';
import { filterBundles } from '../lib/bundles';
import { searchCatalog } from '../lib/search';
import { formatPrice } from '../lib/format';
import { generalInquiryLink } from '../lib/whatsapp';
import { useSiteContact } from '../hooks/useSiteContact';
import { useStorefrontContent } from '../hooks/useStorefrontContent';
import { useBooksPerRow } from '../hooks/useBooksPerRow';
import { booksGridClass, booksGridSizes } from '../lib/booksGrid';
import ProductCard from '../components/ProductCard';
import SearchBox from '../components/SearchBox';
import { IconSearch } from '../components/icons';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';

const SORTS = [
  { id: 'newest', label: 'الأحدث' },
  { id: 'price_asc', label: 'السعر من الأقل إلى الأعلى' },
  { id: 'price_desc', label: 'السعر من الأعلى إلى الأقل' },
  { id: 'title', label: 'الاسم أبجدياً' },
];
const PAGE_SIZE = 12;
const TYPE_TABS = [
  { id: 'all', label: 'الكل' },
  { id: 'books', label: 'الكتب' },
  { id: 'packs', label: 'الباقات' },
];

export function getPaginationItems(currentPage, totalPages) {
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, index) => index + 1);
  if (currentPage <= 3) return [1, 2, 3, 'ellipsis', totalPages];
  if (currentPage >= totalPages - 2) return [1, 'ellipsis', totalPages - 2, totalPages - 1, totalPages];
  return [1, 'ellipsis', currentPage - 1, currentPage, currentPage + 1, 'ellipsis', totalPages];
}

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || 'all';
  const q = params.get('q') || '';
  const showAll = params.get('all') === '1';
  const typeParam = params.get('type');
  const type = typeParam === 'books' || typeParam === 'packs' ? typeParam : 'all';

  const { whatsapp } = useSiteContact();
  const catalogSection = useStorefrontContent()?.catalog;
  const catalogTagline = catalogSection?.visible ? catalogSection.content.tagline : '';
  const booksPerRow = useBooksPerRow();
  const gridSizes = booksGridSizes(booksPerRow);
  const { categories, error: catsError, loading: catsLoading } = useCategories();
  const editionCounts = useWorkEditionCounts();
  const roots = useMemo(() => categories.filter((c) => (c.depth || 0) === 0), [categories]);
  const selected = useMemo(() => categories.find((c) => c.name === category), [categories, category]);
  const trail = useMemo(() => categoryPath(categories, category), [categories, category]);
  const scope = useMemo(
    () => (category === 'all' ? undefined : categoryScopeNames(categories, category)),
    [categories, category]
  );
  const children = useMemo(
    () => (selected ? categories.filter((c) => c.parentId === selected.id) : []),
    [categories, selected]
  );
  const activeRoot = trail[0]?.name;
  // A category deep-link would otherwise fetch twice: once with an empty scope
  // (categories not loaded yet) and again once the subtree names arrive. Wait
  // for categories when a specific category is selected; 'all' needs nothing.
  const scopeReady = category === 'all' || catsLoading === false;
  const {
    books,
    error: booksError,
    loading: booksLoading,
  } = useBooks({ category, categories: scope, enabled: scopeReady });
  const totalBooks = categories.totalBooks ?? books.length;
  const { bundles, error: bundlesError, loading: bundlesLoading } = useBundles();
  const [search, setSearch] = useState(q);
  const searchTimer = useRef(null);
  useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    },
    []
  );
  useEffect(() => {
    setSearch((current) => (current.trim() === q ? current : q));
  }, [q]);
  const scopedBundles = useMemo(() => filterBundles(bundles, { type: 'packs', scope }), [bundles, scope]);
  const searchResults = useMemo(
    () => (q.trim() ? searchCatalog({ books, bundles: scopedBundles, query: q, type }) : null),
    [books, scopedBundles, q, type]
  );
  const heading = q
    ? 'نتائج البحث'
    : type === 'packs'
      ? category === 'all'
        ? 'الباقات'
        : `الباقات في «${category}»`
      : type === 'books'
        ? category === 'all'
          ? 'جميع الكتب'
          : category
        : category === 'all'
          ? 'جميع الكتب والباقات'
          : category;
  // One pass over categories+bundles instead of rebuilding two Maps and a Set
  // per bundle for every chip, on every render (and every keystroke).
  const packCounts = useMemo(() => {
    const map = new Map();
    for (const c of categories) {
      map.set(
        c.name,
        filterBundles(bundles, { type: 'packs', scope: categoryScopeNames(categories, c.name) }).length
      );
    }
    return map;
  }, [categories, bundles]);
  const packCount = (name) => (name === 'all' ? bundles.length : (packCounts.get(name) ?? 0));
  useHead({
    title: q ? `نتائج البحث: ${q}` : heading,
    path: `/catalog${params.toString() ? `?${params.toString()}` : ''}`,
  });
  const loading = booksLoading || bundlesLoading || catsLoading;
  const [sort, setSort] = useState(null);
  const error = booksError || bundlesError || catsError;
  const effectiveSort = q ? sort || 'relevance' : sort === 'relevance' ? 'newest' : sort || 'newest';
  const sortOptions = q ? [{ id: 'relevance', label: 'الأكثر صلة' }, ...SORTS] : SORTS;

  const sorted = useMemo(() => {
    const list = searchResults ?? [
      ...(type === 'packs' ? [] : books),
      ...filterBundles(bundles, { type, scope }),
    ];
    if (effectiveSort === 'relevance') return list;
    const next = [...list];
    if (effectiveSort === 'price_asc') next.sort((a, b) => a.price - b.price);
    else if (effectiveSort === 'price_desc') next.sort((a, b) => b.price - a.price);
    else if (effectiveSort === 'title')
      next.sort((a, b) => (a.title_ar || '').localeCompare(b.title_ar || '', 'ar'));
    else next.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return next;
  }, [searchResults, books, bundles, type, scope, effectiveSort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const requestedPage = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1);
  const currentPage = Math.min(requestedPage, totalPages);
  const visibleBooks = showAll
    ? sorted
    : sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const paginationItems = getPaginationItems(currentPage, totalPages);

  const updateParams = (patch = {}) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value == null || value === '') next.delete(key);
      else next.set(key, String(value));
    }
    setParams(next, { replace: true });
  };

  const changeSearch = (value) => {
    setSearch(value);
    // Debounced: writing the URL per keystroke caused a history.replaceState and
    // a full page re-render (plus a full search pass) on every character.
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      const next = new URLSearchParams(params);
      const trimmed = value.trim();
      if (trimmed) next.set('q', trimmed);
      else next.delete('q');
      next.delete('page');
      next.delete('all');
      setParams(next, { replace: true });
    }, 250);
  };

  const setPage = (page) => updateParams({ page: page <= 1 ? null : page, all: null });

  const changeCategory = (c) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    next.delete('all');
    if (c === 'all') next.delete('category');
    else next.set('category', c);
    setParams(next, { replace: true });
  };

  const changeType = (nextType) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    next.delete('all');
    if (nextType === 'all') next.delete('type');
    else next.set('type', nextType);
    setParams(next, { replace: true });
  };

  return (
    <div className="container-x py-8">
      {/* header */}
      <div className="mb-6">
        {trail.length > 1 && (
          <nav aria-label="مسار التصنيف" className="mb-2 flex flex-wrap items-center gap-1 text-xs text-soft">
            {trail.map((node, index) => (
              <span key={node.id} className="flex items-center gap-1">
                {index > 0 && <span aria-hidden="true">›</span>}
                {index === trail.length - 1 ? (
                  <span className="font-semibold text-ink">{node.name}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => changeCategory(node.name)}
                    className="hover:text-brand"
                  >
                    {node.name}
                  </button>
                )}
              </span>
            ))}
          </nav>
        )}
        <h1 className="text-2xl font-bold text-ink sm:text-3xl">{heading}</h1>
        <p className="mt-1.5 text-sm text-soft">
          {q && (
            <>
              نتائج البحث عن: «<bdi>{q}</bdi>» —{' '}
            </>
          )}
          {loading ? (
            'جارٍ التحميل…'
          ) : (
            <>
              <bdi dir="ltr">{sorted.length}</bdi> منتج متاح
              {catalogTagline ? (
                <>
                  {' '}
                  · <span dir="auto">{catalogTagline}</span>
                </>
              ) : null}
            </>
          )}
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            changeSearch(search);
          }}
          role="search"
          className="mt-4 max-w-xl"
        >
          <SearchBox
            value={search}
            onChange={changeSearch}
            placeholder="ابحث بالعنوان، المؤلف، التصنيف…"
            ariaLabel="البحث في المكتبة"
          />
        </form>
      </div>

      {/* product type tabs */}
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="نوع المنتج">
        {TYPE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={type === tab.id}
            onClick={() => changeType(tab.id)}
            className={`rounded-md px-4 py-2 text-sm font-bold transition ${
              type === tab.id
                ? 'bg-brand text-white'
                : 'bg-white text-ink ring-1 ring-inset ring-line hover:text-brand'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* category chips */}
      <div className="mb-3 flex flex-wrap gap-2">
        <button
          onClick={() => changeCategory('all')}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            category === 'all' ? 'bg-brand text-white' : 'bg-gray-100 text-ink hover:bg-brand-pale'
          }`}
        >
          الكل (<bdi dir="ltr">{type === 'packs' ? bundles.length : totalBooks}</bdi>)
        </button>
        {roots.map((c) => (
          <button
            key={c.id || c.name}
            onClick={() => changeCategory(c.name)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              activeRoot === c.name ? 'bg-brand text-white' : 'bg-gray-100 text-ink hover:bg-brand-pale'
            }`}
          >
            <bdi dir="auto">{c.name}</bdi>{' '}
            {/* The count must never wrap onto its own line: a chip with a 3-digit count
                would otherwise grow taller than the chips beside it. */}
            <span className="whitespace-nowrap">
              (<bdi dir="ltr">{type === 'packs' ? packCount(c.name) : (c.totalCount ?? c.count)}</bdi>)
            </span>
          </button>
        ))}
      </div>

      {/* direct sub-categories of the selected category */}
      {children.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-lg border border-line/60 bg-gray-50 px-3 py-2">
          <span className="text-xs font-semibold text-soft">داخل «{selected.name}»:</span>
          <button
            type="button"
            onClick={() => changeCategory(selected.name)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              category === selected.name
                ? 'bg-brand text-white'
                : 'bg-white text-ink ring-1 ring-inset ring-line hover:text-brand'
            }`}
          >
            كل {selected.name} (
            <bdi dir="ltr">
              {type === 'packs' ? packCount(selected.name) : (selected.totalCount ?? selected.count)}
            </bdi>
            )
          </button>
          {children.map((c) => (
            <button
              key={c.id || c.name}
              type="button"
              onClick={() => changeCategory(c.name)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                category === c.name
                  ? 'bg-brand text-white'
                  : 'bg-white text-ink ring-1 ring-inset ring-line hover:text-brand'
              }`}
            >
              <bdi dir="auto">{c.name}</bdi> (
              <bdi dir="ltr">{type === 'packs' ? packCount(c.name) : (c.totalCount ?? c.count)}</bdi>)
            </button>
          ))}
        </div>
      )}

      {/* toolbar */}
      <div className="mb-6 flex items-center justify-between gap-3">
        {q ? (
          <Button
            variant="link"
            onClick={() => setParams({}, { replace: true })}
            className="h-auto p-0 text-sm font-semibold"
          >
            ✕ إلغاء البحث
          </Button>
        ) : (
          <span className="hidden sm:block" />
        )}
        <div className="relative flex items-center gap-2">
          <span className="text-sm text-soft" id="sort-label">
            ترتيب حسب:
          </span>
          <Select
            value={effectiveSort}
            onValueChange={(value) => {
              setSort(value);
              updateParams({ page: null });
            }}
          >
            <SelectTrigger className="w-auto" aria-labelledby="sort-label">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sortOptions.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* grid */}
      {loading ? (
        <div className={booksGridClass(booksPerRow)}>
          {Array.from({ length: booksPerRow }).map((_, i) => (
            <div key={i} className="card aspect-4/5 animate-pulse bg-gray-100" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-danger">{error}</div>
      ) : sorted.length === 0 ? (
        <Empty className="border border-line/70 bg-gray-50 px-6 py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <IconSearch width={20} height={20} />
            </EmptyMedia>
            <EmptyTitle>
              {q ? 'لا توجد نتائج مطابقة' : type === 'packs' ? 'لا توجد باقات مطابقة' : 'لا توجد كتب مطابقة'}
            </EmptyTitle>
            <EmptyDescription>
              {q
                ? `لم نجد نتائج لـ «${q}». جرّب كلمة أقصر أو ابحث باسم المؤلف أو التصنيف.`
                : whatsapp
                  ? 'جرّب تصنيفاً آخر أو تواصل معنا عبر واتساب لطلب كتاب معيّن.'
                  : 'جرّب تصنيفاً آخر.'}
            </EmptyDescription>
          </EmptyHeader>
          {whatsapp && (
            <EmptyContent>
              <Button asChild>
                <a href={generalInquiryLink('search', whatsapp)} target="_blank" rel="noreferrer noopener">
                  اطلب الكتاب عبر واتساب
                </a>
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <div className={booksGridClass(booksPerRow)}>
          {visibleBooks.map((b) => (
            <ProductCard key={b.id} book={b} sizes={gridSizes} editionCount={editionCounts[b.work_id]} />
          ))}
        </div>
      )}

      {!loading && !error && sorted.length > PAGE_SIZE && (
        <div className="mt-8 flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
          <p className="text-xs text-soft">
            عرض{' '}
            <bdi dir="ltr">
              {showAll ? sorted.length : Math.min((currentPage - 1) * PAGE_SIZE + 1, sorted.length)}–
              {showAll ? sorted.length : Math.min(currentPage * PAGE_SIZE, sorted.length)}
            </bdi>{' '}
            من <bdi dir="ltr">{sorted.length}</bdi> منتجاً
          </p>
          <div
            className="flex flex-wrap items-center justify-center gap-1.5"
            dir="ltr"
            aria-label="التنقل بين صفحات المنتجات"
          >
            {!showAll && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="الصفحة الأولى"
                  onClick={() => setPage(1)}
                  disabled={currentPage === 1}
                >
                  |‹
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="الصفحة السابقة"
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage === 1}
                >
                  ‹
                </Button>
                {paginationItems.map((item, index) =>
                  typeof item === 'number' ? (
                    <Button
                      key={item}
                      type="button"
                      variant={currentPage === item ? 'default' : 'outline'}
                      size="sm"
                      aria-current={currentPage === item ? 'page' : undefined}
                      aria-label={`الصفحة ${item}`}
                      onClick={() => setPage(item)}
                    >
                      {item}
                    </Button>
                  ) : (
                    <span key={`${item}-${index}`} className="px-1 text-sm text-soft" aria-hidden="true">
                      …
                    </span>
                  )
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="الصفحة التالية"
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage === totalPages}
                >
                  ›
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="الصفحة الأخيرة"
                  onClick={() => setPage(totalPages)}
                  disabled={currentPage === totalPages}
                >
                  ›|
                </Button>
              </>
            )}
            <Button
              type="button"
              variant={showAll ? 'default' : 'outline'}
              size="sm"
              aria-pressed={showAll}
              onClick={() => updateParams({ all: showAll ? null : '1', page: null })}
            >
              {showAll ? 'عرض الصفحات' : 'عرض الكل'}
            </Button>
          </div>
        </div>
      )}

      {/* sample prices strip */}
      {sorted.length > 0 && (
        <div className="mt-10 flex flex-wrap items-center justify-center gap-2 text-xs text-gray-500">
          <span>{type === 'packs' ? 'الباقات تبدأ من' : 'الكتب تبدأ من'}</span>
          <span className="font-bold text-brand">{formatPrice(Math.min(...sorted.map((b) => b.price)))}</span>
        </div>
      )}
    </div>
  );
}
