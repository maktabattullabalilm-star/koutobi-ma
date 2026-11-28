import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  WORK_GROUPS_PAGE_SIZE,
  adminCreateWork,
  adminGetSuggestedWorkGroups,
  adminLinkBooks,
} from '../../lib/admin';
import { editionLabel, formatPrice, isSoldOut } from '../../lib/format';
import { useToast } from '../../components/Toast';
import PageHeader from '../../components/admin/PageHeader';
import AdminPagination from '../../components/admin/AdminPagination';
import BookCover from '../../components/BookCover';
import { IconInfo } from '../../components/icons';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';

/**
 * Everything a reviewer needs to judge whether two rows are one work or two different books
 * with a similar title. All of it already arrives with the group — opening this panel must
 * never fire a request, because the reviewer hovers across dozens of rows.
 */
function BookDetails({ book }) {
  const price = formatPrice(book.price);
  const wasPrice =
    book.old_price && Number(book.old_price) > Number(book.price) ? formatPrice(book.old_price) : '';
  const categories = Array.isArray(book.categories) ? book.categories.join(' · ') : '';

  const rows = [
    ['العنوان', book.title_ar],
    ['العنوان الفرعي', book.subtitle_ar],
    ['المؤلف', book.author_ar],
    ['الناشر', book.publisher_ar],
    ['الطبعة', book.edition_ar],
    ['المقاس', book.size_ar],
    ['التجليد', book.binding_ar],
    ['الورق', book.paper_ar],
    ['الصفحات', book.pages ? `${book.pages}` : ''],
    ['ISBN', book.isbn],
    ['التصنيفات', categories],
    ['المجموعة', book.work_id ? 'مرتبطة بطبعات' : 'غير مرتبطة'],
  ].filter(([, value]) => value);

  return (
    <div className="w-80">
      <div className="mb-2 border-b border-line/70 pb-2">
        <span className="text-sm font-bold text-brand">{price}</span>
        {wasPrice && <span className="ms-2 text-xs text-soft line-through">{wasPrice}</span>}
        <span className="ms-2 text-xs font-semibold text-ink">
          {isSoldOut(book) ? 'نفدت الكمية' : `متوفر${book.stock_qty != null ? ` · ${book.stock_qty}` : ''}`}
        </span>
      </div>

      <dl className="space-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex gap-2 text-xs">
            <dt className="w-20 shrink-0 text-soft">{label}</dt>
            <dd
              dir="auto"
              className={`min-w-0 flex-1 font-semibold text-ink ${label === 'ISBN' ? 'font-mono' : ''}`}
            >
              {label === 'ISBN' ? <bdi dir="ltr">{value}</bdi> : value}
            </dd>
          </div>
        ))}
      </dl>

      {book.description_ar && (
        <div className="mt-2 border-t border-line/70 pt-2">
          <p className="mb-1 text-xs text-soft">الوصف</p>
          <p dir="auto" className="max-h-28 overflow-y-auto text-xs leading-relaxed text-ink">
            {book.description_ar}
          </p>
        </div>
      )}

      <div className="mt-2.5 flex gap-3 border-t border-line/70 pt-2">
        <Link
          to={`/book/${book.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-brand hover:underline"
        >
          عرض في المتجر
        </Link>
        <Link
          to={`/admin/books/${book.id}/edit`}
          className="text-xs font-semibold text-brand hover:underline"
        >
          تعديل
        </Link>
      </div>
    </div>
  );
}

/**
 * Suggested edition groups («الطبعات»).
 *
 * The catalogue already holds many rows that are the same work from different publishers.
 * Linking them one book at a time means opening dozens of edit forms, so this screen shows
 * the candidates and links a whole group in one click.
 *
 * Grouping runs server-side (`admin_suggest_work_groups`): a duplicate's members are often on
 * different pages of the catalogue, so grouping a 20-row slice in the browser would miss most
 * of them. Only one page of groups — 20 by default — ever crosses the wire.
 *
 * Suggestions are only a starting point: the same title can be a different work, so every
 * member is individually unticked before linking and its (i) panel shows the full record.
 */
export default function WorksAdmin() {
  const { show } = useToast();
  const [groups, setGroups] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState({}); // groupKey → Set(bookId)
  // Which row's details panel is open. Hover opens it, and clicking the (i) still works for
  // touch devices where hover never fires.
  const [hovered, setHovered] = useState('');
  // Delays closing the details panel so the pointer can travel from row to panel (portalled).
  const hoverTimer = useRef(null);
  const [busyKey, setBusyKey] = useState('');

  const load = useCallback(async (targetPage) => {
    setError('');
    try {
      const result = await adminGetSuggestedWorkGroups({
        page: targetPage,
        pageSize: WORK_GROUPS_PAGE_SIZE,
      });
      setGroups(result.groups);
      setTotal(result.total);
      setPicked(
        Object.fromEntries(result.groups.map((group) => [group.key, new Set(group.books.map((b) => b.id))]))
      );
    } catch (err) {
      setError(err.message);
      setGroups([]);
      setTotal(0);
    }
  }, []);

  useEffect(() => {
    load(page);
  }, [load, page]);

  const totalPages = Math.max(1, Math.ceil(total / WORK_GROUPS_PAGE_SIZE));

  // On the last page, linking a group can empty it — step back instead of showing a blank page.
  const afterLink = async () => {
    const remaining = (groups?.length ?? 0) - 1;
    const nextPage = remaining <= 0 && page > 1 ? page - 1 : page;
    if (nextPage !== page) setPage(nextPage);
    else await load(page);
  };

  const toggle = (groupKey, bookId) =>
    setPicked((prev) => {
      const next = new Set(prev[groupKey] || []);
      if (next.has(bookId)) next.delete(bookId);
      else next.add(bookId);
      return { ...prev, [groupKey]: next };
    });

  const linkGroup = async (group) => {
    const ids = [...(picked[group.key] || [])];
    if (ids.length < 2) {
      show('اختر طبعتين على الأقل للربط', 'error');
      return;
    }
    setBusyKey(group.key);
    try {
      const work = await adminCreateWork(group.title_ar);
      await adminLinkBooks(work.id, ids);
      show(`تم ربط ${ids.length} طبعات ✓`);
      await afterLink();
    } catch (err) {
      show(err.message, 'error');
    } finally {
      setBusyKey('');
    }
  };

  const summary = useMemo(
    () => (total ? `${total} مجموعة مقترحة · صفحة ${page} من ${totalPages}` : ''),
    [total, page, totalPages]
  );

  if (groups === null) {
    return (
      <div className="py-20 text-center">
        <Spinner className="mx-auto size-8 text-brand" />
        <p className="mt-3 text-sm text-soft">جارٍ تحليل الكتب…</p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="الطبعات"
        description="المجموعات المقترحة من الكتب التي تبدو طبعة واحدة لكتاب واحد. راجع كل مجموعة ثم اربطها."
        crumbs={[{ label: 'الطبعات' }]}
      />

      {error && (
        <p className="mb-4 rounded-lg bg-rose-50 px-4 py-2 text-sm font-medium text-danger">{error}</p>
      )}

      {!groups.length ? (
        <div className="card border border-line/70 p-10 text-center">
          <p className="text-sm text-soft">
            لا توجد مجموعات مقترحة في هذه الصفحة — كل الكتب إما مفردة أو مرتبطة بالفعل.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-soft">
            {summary} — المقترح يعتمد على تطابق صدر العنوان بعد تجاهل التشكيل، وتظهر آخر الأحرف عادةً اسم
            الناشر أو المحقق، لذلك راجع كل عضو قبل الربط.
          </p>

          {groups.map((group) => {
            const chosen = picked[group.key] || new Set();
            return (
              <div key={group.key} className="card border border-line/70 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 dir="auto" className="truncate font-bold text-ink">
                      {group.title_ar}
                    </h3>
                    <p dir="auto" className="truncate text-xs text-soft">
                      {group.author_ar || 'بدون مؤلف'} · {editionLabel(group.books.length)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyKey === group.key || chosen.size < 2}
                    onClick={() => linkGroup(group)}
                  >
                    ربط {chosen.size} طبعات
                  </Button>
                </div>

                <ul className="divide-y divide-line/70 rounded-lg border border-line bg-white">
                  {group.books.map((book) => (
                    <li
                      key={book.id}
                      className="flex items-start gap-3 p-2 hover:bg-gray-50"
                      // Hover opens the panel. The content renders in a portal, so leaving the
                      // row must be delayed: otherwise moving the pointer into the panel closes
                      // it before it can be read (or its links clicked).
                      onMouseEnter={() => {
                        if (hoverTimer.current) clearTimeout(hoverTimer.current);
                        setHovered(book.id);
                      }}
                      onMouseLeave={() => {
                        hoverTimer.current = setTimeout(() => {
                          setHovered((current) => (current === book.id ? '' : current));
                        }, 150);
                      }}
                    >
                      <input
                        type="checkbox"
                        className="mt-4 h-4 w-4 shrink-0 accent-brand"
                        aria-label={`اختيار ${book.publisher_ar || book.title_ar}`}
                        checked={chosen.has(book.id)}
                        onChange={() => toggle(group.key, book.id)}
                      />
                      <BookCover
                        src={book.cover_image}
                        alt={book.title_ar}
                        className="h-16 w-11 shrink-0 overflow-hidden rounded border border-line/60"
                      />
                      <label className="min-w-0 flex-1 cursor-pointer">
                        {/* Publisher alone cannot tell two editions apart — same publisher
                            ships different titles. The title is the identifying line. */}
                        <span dir="auto" className="block text-sm font-semibold leading-snug text-ink">
                          {book.title_ar}
                        </span>
                        <span dir="auto" className="mt-0.5 block text-xs text-soft">
                          {book.publisher_ar || 'بدون ناشر'}
                          {book.author_ar ? ` · ${book.author_ar}` : ''}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-soft">
                          <b className="tabular-nums text-brand">{formatPrice(book.price)}</b>
                          {book.pages ? <span>{book.pages} صفحة</span> : null}
                          {book.size_ar ? <span>{book.size_ar}</span> : null}
                          {book.binding_ar ? <span>{book.binding_ar}</span> : null}
                          {book.edition_ar ? <span>طبعة {book.edition_ar}</span> : null}
                          {isSoldOut(book) ? <span className="font-semibold text-danger">نفدت</span> : null}
                          {book.work_id ? <span className="font-semibold text-brand">مرتبطة</span> : null}
                        </span>
                      </label>

                      <Popover
                        open={hovered === book.id}
                        onOpenChange={(next) => setHovered(next ? book.id : '')}
                      >
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            aria-label={`تفاصيل ${book.title_ar}`}
                            className="grid size-7 shrink-0 place-items-center rounded-full text-soft transition hover:bg-brand-pale hover:text-brand"
                          >
                            <IconInfo width={16} height={16} />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="end"
                          className="w-auto p-3"
                          onMouseEnter={() => {
                            if (hoverTimer.current) clearTimeout(hoverTimer.current);
                            setHovered(book.id);
                          }}
                          onMouseLeave={() => {
                            hoverTimer.current = setTimeout(() => {
                              setHovered((current) => (current === book.id ? '' : current));
                            }, 150);
                          }}
                        >
                          <BookDetails book={book} />
                        </PopoverContent>
                      </Popover>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}

          <AdminPagination page={page} totalPages={totalPages} onChange={setPage} label="صفحات المجموعات" />
        </div>
      )}
    </div>
  );
}
