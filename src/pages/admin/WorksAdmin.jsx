import { useCallback, useEffect, useMemo, useState } from 'react';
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
 * The one fact a reviewer needs to decide whether two rows are the same work: are they the
 * same book from different publishers, or genuinely different books that share a title?
 * Everything here comes from the row itself; nothing is fetched per book.
 */
function BookDetails({ book }) {
  const rows = [
    ['العنوان', book.title_ar],
    ['المؤلف', book.author_ar],
    ['الناشر', book.publisher_ar],
    ['الصفحات', book.pages ? `${book.pages} صفحة` : ''],
    [
      'الحالة',
      isSoldOut(book) ? 'نفدت الكمية' : `متوفر${book.stock_qty != null ? ` (${book.stock_qty})` : ''}`,
    ],
    ['المجموعة', book.work_id ? 'مرتبطة بطبعات' : 'غير مرتبطة'],
  ].filter(([, value]) => value);

  return (
    <div className="w-64">
      <p className="mb-2 text-xs font-bold text-ink">بيانات النسخة</p>
      <dl className="space-y-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex gap-2 text-xs">
            <dt className="w-16 shrink-0 text-soft">{label}</dt>
            <dd dir="auto" className="min-w-0 flex-1 font-semibold text-ink">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-2.5 flex gap-2 border-t border-line/70 pt-2">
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
                    <li key={book.id} className="flex items-center gap-3 p-2 hover:bg-gray-50">
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 accent-brand"
                        aria-label={`اختيار ${book.publisher_ar || book.title_ar}`}
                        checked={chosen.has(book.id)}
                        onChange={() => toggle(group.key, book.id)}
                      />
                      <BookCover
                        src={book.cover_image}
                        alt={book.title_ar}
                        className="h-11 w-8 shrink-0 overflow-hidden rounded"
                      />
                      <label className="min-w-0 flex-1 cursor-pointer" dir="auto">
                        <span className="block truncate text-sm font-semibold text-ink">
                          {book.publisher_ar || 'بدون ناشر'}
                        </span>
                        <span className="block truncate text-xs text-soft">
                          {book.pages ? `${book.pages} صفحة · ` : ''}
                          {formatPrice(book.price)}
                          {isSoldOut(book) ? ' · نفدت' : ''}
                          {book.work_id ? ' · مرتبطة' : ''}
                        </span>
                      </label>

                      {/* The row only shows publisher/pages/price; deciding whether two rows
                          are one work needs the author and the full title. */}
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            aria-label={`تفاصيل ${book.publisher_ar || book.title_ar}`}
                            className="grid size-7 shrink-0 place-items-center rounded-full text-soft transition hover:bg-brand-pale hover:text-brand"
                          >
                            <IconInfo width={16} height={16} />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-auto p-3">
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
