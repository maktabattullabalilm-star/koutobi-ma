import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { getCategories } from '../lib/api';
import { buildCategoryTree } from '../lib/catalog';
import { IconCart, IconChevronDown, IconChevronLeft, IconChevronRight, IconClose, IconMenu } from './icons';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import SearchAutocomplete from './SearchAutocomplete';
import StoreBrand from './StoreBrand';
import HashLink from './HashLink';

function CategoryTreeLinks({ nodes = [] }) {
  return (
    <ul className="space-y-0.5">
      {nodes.map((node) => (
        <li key={node.id || node.name}>
          <Link
            to={`/catalog?category=${encodeURIComponent(node.name)}`}
            className="flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm font-medium text-ink transition hover:bg-brand-pale hover:text-brand"
          >
            <bdi dir="auto" className="min-w-0 truncate">
              {node.name}
            </bdi>
            {node.totalCount != null && (
              <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-soft">
                {node.totalCount}
              </span>
            )}
          </Link>
          {node.children?.length > 0 && (
            <div className="ms-2 border-s border-line/60 ps-1">
              <CategoryTreeLinks nodes={node.children} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function MobileCategoryLinks({ nodes = [], depth = 0, onNavigate }) {
  return nodes.map((node) => (
    <div key={node.id || node.name}>
      <Link
        to={`/catalog?category=${encodeURIComponent(node.name)}`}
        onClick={onNavigate}
        style={{ paddingInlineStart: `${12 + depth * 14}px` }}
        className="flex items-center justify-between gap-2 rounded-md py-3 pe-3 text-sm font-medium text-ink hover:bg-brand-pale hover:text-brand"
      >
        <span className="min-w-0 truncate">
          {depth > 0 && (
            <span className="me-1 text-soft" aria-hidden="true">
              ↳
            </span>
          )}
          <bdi dir="auto">{node.name}</bdi>
        </span>
        {node.totalCount != null && (
          <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-soft">
            {node.totalCount}
          </span>
        )}
      </Link>
      {node.children?.length > 0 && (
        <MobileCategoryLinks nodes={node.children} depth={depth + 1} onNavigate={onNavigate} />
      )}
    </div>
  ));
}

function NavSeparator() {
  return (
    <span aria-hidden="true" className="shrink-0 select-none text-[10px] leading-none text-gray-300">
      ·
    </span>
  );
}

export default function Header() {
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [categories, setCategories] = useState([]);
  const [openMenu, setOpenMenu] = useState(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const closeTimer = useRef(null);
  const scrollRef = useRef(null);
  const endSignRef = useRef(undefined);
  const navigate = useNavigate();
  const location = useLocation();
  const tree = useMemo(() => buildCategoryTree(categories), [categories]);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (location.pathname !== '/catalog') return;
    const next = new URLSearchParams(location.search).get('q') || '';
    setQ((current) => (current === next ? current : next));
  }, [location.pathname, location.search]);

  useEffect(() => {
    setOpenMenu(null);
  }, [location.pathname, location.search]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const pos = Math.abs(el.scrollLeft);
      const next = { start: pos > 1, end: max - pos > 1 };
      // Scroll fires continuously; a fresh object each time re-rendered the whole
      // header (and nav) on every tick. Only commit when the state really changes.
      setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, [tree]);

  const openMenuNow = (key) => {
    clearTimeout(closeTimer.current);
    setOpenMenu(key);
  };

  const scheduleClose = () => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpenMenu(null), 150);
  };

  // RTL-aware horizontal paging: detect once whether scrollLeft goes negative
  // (modern spec) or positive (legacy) toward the inline-end, then page by 60%.
  const scrollRowBy = (dir) => {
    const el = scrollRef.current;
    if (!el) return;
    if (endSignRef.current === undefined) {
      const before = el.scrollLeft;
      el.scrollLeft = -1;
      endSignRef.current = el.scrollLeft < 0 ? -1 : 1;
      el.scrollLeft = before;
    }
    const step = Math.max(180, Math.round(el.clientWidth * 0.6));
    el.scrollBy({
      left: (dir === 'end' ? endSignRef.current : -endSignRef.current) * step,
      behavior: 'smooth',
    });
  };

  const submitSearch = (e) => {
    e.preventDefault();
    navigate(q.trim() ? `/catalog?q=${encodeURIComponent(q.trim())}` : '/catalog');
    setOpen(false);
  };

  const navLink =
    'shrink-0 whitespace-nowrap px-1 py-2 text-xs font-medium text-ink transition hover:text-brand';

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-white/95 backdrop-blur-sm">
      <div className="container-x">
        {/* top row */}
        <div className="flex h-16 items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="xl:hidden"
            onClick={() => setOpen(true)}
            aria-label="القائمة"
          >
            <IconMenu />
          </Button>

          <StoreBrand compact />

          <form onSubmit={submitSearch} role="search" className="mx-auto hidden w-full max-w-md xl:block">
            <SearchAutocomplete
              value={q}
              onChange={setQ}
              placeholder="ابحث عن كتاب، مؤلف، تصنيف…"
              ariaLabel="البحث في المكتبة"
              className="w-full"
            />
          </form>

          <div className="ms-auto flex items-center gap-1.5 xl:ms-0">
            <Link
              to="/cart"
              className="relative flex h-11 w-11 items-center justify-center rounded-md text-ink hover:text-brand"
              aria-label="سلة التسوق"
            >
              <IconCart />
              {count > 0 && (
                <span className="absolute -top-0.5 -start-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>
      </div>

      {/* nav row — one line, horizontally scrollable */}
      <nav className="hidden border-t border-line/60 xl:block">
        <div className="container-x">
          <div className="relative">
            <div
              ref={scrollRef}
              className="flex flex-nowrap items-center overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <Link to="/catalog" className={navLink}>
                كل الكتب
              </Link>
              <NavSeparator />
              <Link to="/packs" className={navLink}>
                الباقات
              </Link>
              {tree.map((c) => {
                const key = c.id || c.name;
                return (
                  <Fragment key={key}>
                    <NavSeparator />
                    {c.children?.length > 0 ? (
                      <Popover
                        open={openMenu === key}
                        onOpenChange={(next) => (next ? openMenuNow(key) : scheduleClose())}
                      >
                        <PopoverTrigger asChild>
                          <Link
                            to={`/catalog?category=${encodeURIComponent(c.name)}`}
                            className={`${navLink} inline-flex items-center gap-0.5`}
                            onMouseEnter={() => openMenuNow(key)}
                          >
                            <bdi dir="auto">{c.name}</bdi>
                            <IconChevronDown width={11} height={11} className="text-soft" />
                          </Link>
                        </PopoverTrigger>
                        <PopoverContent
                          align="start"
                          sideOffset={6}
                          className="w-72 overflow-hidden p-0"
                          onMouseEnter={() => openMenuNow(key)}
                          onMouseLeave={scheduleClose}
                        >
                          <div className="border-b border-line/60 bg-gray-50 px-3 py-2">
                            <p className="text-[11px] font-bold text-soft">تصنيفات «{c.name}»</p>
                          </div>
                          <div className="max-h-[70vh] overflow-y-auto p-2">
                            <CategoryTreeLinks nodes={c.children} />
                          </div>
                          <Link
                            to={`/catalog?category=${encodeURIComponent(c.name)}`}
                            onClick={() => setOpenMenu(null)}
                            className="flex items-center justify-between border-t border-line/60 px-3 py-2.5 text-xs font-bold text-brand transition hover:bg-brand-pale"
                          >
                            <span>عرض كل «{c.name}»</span>
                            <span aria-hidden="true">←</span>
                          </Link>
                        </PopoverContent>
                      </Popover>
                    ) : (
                      <Link to={`/catalog?category=${encodeURIComponent(c.name)}`} className={navLink}>
                        <bdi dir="auto">{c.name}</bdi>
                      </Link>
                    )}
                  </Fragment>
                );
              })}
              <NavSeparator />
              <HashLink to="/#how" className={navLink}>
                كيف أطلب؟
              </HashLink>
            </div>
            {edges.start && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 start-0 w-14 bg-linear-to-l from-white to-transparent"
                />
                <button
                  type="button"
                  onClick={() => scrollRowBy('start')}
                  aria-label="عرض التصنيفات السابقة"
                  className="absolute start-0.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-brand text-white shadow-md transition hover:bg-brand-dark"
                >
                  <IconChevronRight width={16} height={16} />
                </button>
              </>
            )}
            {edges.end && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 end-0 w-14 bg-linear-to-r from-white to-transparent"
                />
                <button
                  type="button"
                  onClick={() => scrollRowBy('end')}
                  aria-label="عرض المزيد من التصنيفات"
                  className="absolute end-0.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-brand text-white shadow-md transition hover:bg-brand-dark"
                >
                  <IconChevronLeft width={16} height={16} />
                </button>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* mobile drawer */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex w-80 max-w-[85vw] flex-col p-0 xl:hidden">
          <SheetHeader className="border-b border-line px-4 py-4 text-start">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-lg font-bold">
                <StoreBrand compact onClick={() => setOpen(false)} />
              </SheetTitle>
              <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="إغلاق">
                <IconClose />
              </Button>
            </div>
          </SheetHeader>

          <form
            onSubmit={submitSearch}
            role="search"
            className="flex items-center gap-2 border-b border-line px-4 py-3"
          >
            <SearchAutocomplete
              value={q}
              onChange={setQ}
              placeholder="ابحث…"
              ariaLabel="البحث في المكتبة"
              className="flex-1"
              onNavigate={() => setOpen(false)}
            />
            <Button type="submit" className="px-4 py-2">
              بحث
            </Button>
          </form>

          <nav className="flex-1 overflow-y-auto px-2 py-3">
            <Link
              to="/catalog"
              onClick={() => setOpen(false)}
              className="block rounded-md px-3 py-3 text-sm font-medium text-ink hover:bg-brand-pale hover:text-brand"
            >
              كل الكتب
            </Link>
            <Link
              to="/packs"
              onClick={() => setOpen(false)}
              className="block rounded-md px-3 py-3 text-sm font-medium text-ink hover:bg-brand-pale hover:text-brand"
            >
              الباقات
            </Link>
            <MobileCategoryLinks nodes={tree} onNavigate={() => setOpen(false)} />
            <HashLink
              to="/#how"
              onClick={() => setOpen(false)}
              className="block rounded-md px-3 py-3 text-sm font-medium text-ink hover:bg-brand-pale hover:text-brand"
            >
              كيف أطلب؟
            </HashLink>
          </nav>
        </SheetContent>
      </Sheet>
    </header>
  );
}
