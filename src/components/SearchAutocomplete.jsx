import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { formatPrice } from '../lib/format';
import useBookSearchSuggestions, { MIN_QUERY_LENGTH } from '../hooks/useBookSearchSuggestions';
import BookCover from './BookCover';
import SearchBox from './SearchBox';

/**
 * Header search with live top-3 book suggestions (backlog 32).
 *
 * Typing the first letter opens the list. Clicking a row — or highlighting it
 * with the arrow keys and pressing Enter — opens the book page directly. With
 * no highlighted row, Enter keeps the old behaviour and submits the surrounding
 * form (catalog results).
 */
export default function SearchAutocomplete({
  value,
  onChange,
  onNavigate,
  placeholder = 'ابحث عن كتاب، مؤلف، تصنيف…',
  ariaLabel = 'البحث في المكتبة',
  className = '',
  inputClassName = '',
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const listId = useId();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const { items, error, ready } = useBookSearchSuggestions(value);
  const term = String(value || '').trim();
  const show = open && term.length >= MIN_QUERY_LENGTH;
  const pending = show && !ready && !error;

  useEffect(() => {
    setActive(-1);
  }, [value]);

  useEffect(() => {
    setOpen(false);
    setActive(-1);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!show) return;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [show]);

  const finish = () => {
    setOpen(false);
    setActive(-1);
    onNavigate?.();
  };

  const choose = (book) => {
    onChange('');
    finish();
    navigate(`/book/${book.id}`);
  };

  const openAll = () => {
    const query = term;
    finish();
    navigate(query ? `/catalog?q=${encodeURIComponent(query)}` : '/catalog');
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((current) => Math.min(current + 1, items.length - 1));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (event.key === 'Enter' && show && active >= 0 && items[active]) {
      event.preventDefault();
      choose(items[active]);
    }
  };

  const optionId = (index) => `${listId}-option-${index}`;
  const showPanel = show && (pending || error || ready);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <SearchBox
        value={value}
        onChange={(next) => {
          setOpen(true);
          onChange(next);
        }}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        inputClassName={inputClassName}
        inputProps={{
          role: 'combobox',
          autoComplete: 'off',
          'aria-autocomplete': 'list',
          'aria-expanded': show,
          'aria-controls': show ? listId : undefined,
          'aria-activedescendant': show && active >= 0 ? optionId(active) : undefined,
          onFocus: () => setOpen(true),
          onKeyDown,
        }}
      />

      {showPanel && (
        <div
          id={listId}
          role="listbox"
          aria-label="اقتراحات البحث"
          className="absolute inset-x-0 top-full z-50 mt-1.5 max-h-[70vh] overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-lift"
        >
          {pending && <p className="px-3 py-3 text-sm text-soft">جارٍ البحث…</p>}

          {!pending && error && (
            <p className="px-3 py-3 text-sm text-soft" role="alert">
              {error}
            </p>
          )}

          {!pending && !error && items.length === 0 && (
            <p className="px-3 py-3 text-sm text-soft">لا توجد نتائج مطابقة.</p>
          )}

          {items.map((book, index) => (
            <button
              key={book.id}
              id={optionId(index)}
              type="button"
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(book)}
              className={`flex w-full items-center gap-3 px-3 py-2.5 text-start transition ${
                index === active ? 'bg-brand-pale' : 'hover:bg-gray-50'
              }`}
            >
              <BookCover
                src={book.cover_image}
                alt=""
                className="h-14 w-10 shrink-0 rounded"
                imgClassName="h-full w-full object-cover"
                sizes="40px"
              />
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block truncate text-sm font-semibold text-ink">
                  {book.title_ar}
                </span>
                {(book.author_ar || book.category) && (
                  <span dir="auto" className="block truncate text-xs text-soft">
                    {book.author_ar || book.category}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-sm font-bold text-brand">{formatPrice(book.price)}</span>
            </button>
          ))}

          <div className="mt-1 border-t border-line/60">
            <button
              type="button"
              onClick={openAll}
              className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-bold text-brand transition hover:bg-brand-pale"
            >
              <span>عرض كل النتائج</span>
              <span aria-hidden="true">←</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
