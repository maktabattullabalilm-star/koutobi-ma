import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import BookCover from '../BookCover';
import { Input } from '@/components/ui/input';

/** Short label used in admin lists: Arabic title, else the legacy title. */
export function bookLabel(book) {
  return book?.title_ar || book?.title || 'بدون عنوان';
}

/**
 * Searchable book list used by admin pickers (hero slides, linked editions).
 *
 * Only the "type a name, click a book" part is shared — ordering and selection limits stay
 * with the caller, because they differ per feature. Filtering is local over the bounded book
 * list the admin pages already load, so typing is instant.
 */
export default function BookSearchPicker({
  books = [],
  loading = false,
  error = '',
  excludeIds = [],
  onPick,
  disabled = false,
  disabledLabel = '',
  emptyLabel = 'لا توجد كتب مطابقة.',
  limit = 60,
  inputLabel = 'ابحث عن كتاب',
  inputPlaceholder = 'اسم الكتاب أو المؤلف',
  showInactive = true,
}) {
  const [query, setQuery] = useState('');
  const excluded = useMemo(() => new Set(excludeIds), [excludeIds]);
  const term = query.trim().toLowerCase();

  const available = useMemo(
    () =>
      books
        .filter((book) => !excluded.has(book.id))
        .filter((book) => {
          if (!term) return true;
          return [book.title_ar, book.title, book.author_ar]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(term));
        })
        .slice(0, limit),
    [books, term, excluded, limit]
  );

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
            onChange={(event) => setQuery(event.target.value)}
            placeholder={inputPlaceholder}
            className="pe-9"
          />
        </div>
      </label>
      {error && <p className="mt-2 text-xs font-medium text-danger">{error}</p>}
      {loading ? (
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
                    <span className="block truncate text-sm font-semibold text-ink">{bookLabel(book)}</span>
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
    </div>
  );
}
