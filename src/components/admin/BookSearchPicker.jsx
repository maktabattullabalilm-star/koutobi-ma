import { useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import BookCover from '../BookCover';
import AdminPagination from './AdminPagination';
import { Input } from '@/components/ui/input';

/** Short label used in admin lists: Arabic title, else the legacy title. */
export function bookLabel(book) {
  return book?.title_ar || book?.title || 'بدون عنوان';
}

/**
 * Searchable, paged book picker for admin screens.
 *
 * Two modes:
 * - `books` + `onPick` — the caller already holds a bounded list (hero slides pick from the
 *   admin book list it loads anyway); filtering is local and instant.
 * - `fetchPage` + `onPick` — the caller does not hold the catalogue. Every keystroke and page
 *   change runs `fetchPage({ q, page, pageSize })`, so only one page (20 by default) is ever
 *   downloaded. This is the default for anything that would otherwise load every book.
 */
export default function BookSearchPicker({
  books,
  fetchPage,
  loading = false,
  error = '',
  excludeIds = [],
  onPick,
  disabled = false,
  disabledLabel = '',
  emptyLabel = 'لا توجد كتب مطابقة.',
  limit = 60,
  pageSize = 20,
  inputLabel = 'ابحث عن كتاب',
  inputPlaceholder = 'اسم الكتاب أو المؤلف',
  showInactive = true,
}) {
  const paged = typeof fetchPage === 'function';
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const excluded = useMemo(() => new Set(excludeIds), [excludeIds]);

  // Server mode: one page per query/page change, debounced so typing does not spam the API.
  useEffect(() => {
    if (!paged) return undefined;
    let cancelled = false;
    setBusy(true);
    const timer = setTimeout(
      async () => {
        try {
          const result = await fetchPage({ q: query.trim(), page, pageSize });
          if (cancelled) return;
          setRows(result.rows || []);
          setTotal(result.total || 0);
          setFetchError('');
        } catch (err) {
          if (!cancelled) setFetchError(err.message);
        } finally {
          if (!cancelled) setBusy(false);
        }
      },
      query ? 250 : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [paged, fetchPage, query, page, pageSize]);

  const term = query.trim().toLowerCase();
  const local = useMemo(() => {
    if (paged) return [];
    return (books || [])
      .filter((book) => !excluded.has(book.id))
      .filter((book) => {
        if (!term) return true;
        return [book.title_ar, book.title, book.author_ar]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));
      })
      .slice(0, limit);
  }, [paged, books, term, excluded, limit]);

  const available = (paged ? rows : local).filter((book) => !excluded.has(book.id));
  const totalPages = paged ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  const showList = (paged ? busy : loading) === false;
  const shownError = error || fetchError;

  return (
    <div>
      <label className="block">
        <span className="text-sm font-semibold text-ink">{inputLabel}</span>
        <div className="relative mt-1.5">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 end-3 my-auto text-soft"
          />
          <Input
            dir="rtl"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder={inputPlaceholder}
            className="pe-9"
          />
        </div>
      </label>
      {shownError && <p className="mt-2 text-xs font-medium text-danger">{shownError}</p>}
      {!showList ? (
        <p className="mt-3 text-sm text-soft">جارٍ تحميل الكتب…</p>
      ) : (
        <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto rounded-md border border-line bg-white p-1">
          {available.map((book) => {
            const inactive = showInactive && book.is_active === false;
            return (
              <li key={book.id}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onPick(book.id)}
                  className="flex w-full items-center gap-3 rounded p-2 text-start transition hover:bg-brand-pale disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <BookCover
                    src={book.cover_image}
                    alt={bookLabel(book)}
                    className="h-11 w-8 shrink-0 overflow-hidden rounded"
                  />
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate text-sm font-semibold text-ink">
                      {bookLabel(book)}
                    </span>
                    <span className="block truncate text-xs text-soft">{book.author_ar || '—'}</span>
                  </span>
                  {inactive && (
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-soft">
                      غير منشور
                    </span>
                  )}
                  <Plus size={16} aria-hidden="true" className="text-brand" />
                </button>
              </li>
            );
          })}
          {!available.length && (
            <li className="px-3 py-6 text-center text-sm text-soft">
              {disabled ? disabledLabel || emptyLabel : emptyLabel}
            </li>
          )}
        </ul>
      )}
      {paged && (
        <AdminPagination page={page} totalPages={totalPages} onChange={setPage} label="صفحات الكتب" />
      )}
    </div>
  );
}
