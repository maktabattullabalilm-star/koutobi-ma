import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminCreateWork, adminGetBooks, adminLinkBooks, adminSuggestWorkGroups } from '../../lib/admin';
import { editionLabel, formatPrice } from '../../lib/format';
import { useToast } from '../../components/Toast';
import PageHeader from '../../components/admin/PageHeader';
import BookCover from '../../components/BookCover';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

/**
 * Suggested edition groups («الطبعات»).
 *
 * The catalogue already holds many rows that are the same work from different publishers.
 * Linking them one book at a time means opening dozens of edit forms, so this screen shows
 * the candidates it found — grouped by normalized title + author — and links a whole group
 * in one click.
 *
 * Suggestions are only a starting point: the same title can be a different work, so every
 * member is individually unticked before linking.
 */
export default function WorksAdmin() {
  const { show } = useToast();
  const [books, setBooks] = useState(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState({}); // groupKey → Set(bookId)
  const [busyKey, setBusyKey] = useState('');

  const load = async () => {
    setError('');
    try {
      const rows = (await adminGetBooks()) || [];
      setBooks(rows);
      setPicked(
        Object.fromEntries(
          adminSuggestWorkGroups(rows).map((group) => [group.key, new Set(group.books.map((b) => b.id))])
        )
      );
    } catch (err) {
      setError(err.message);
      setBooks([]);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const groups = useMemo(() => (books ? adminSuggestWorkGroups(books) : []), [books]);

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
      await load();
    } catch (err) {
      show(err.message, 'error');
    } finally {
      setBusyKey('');
    }
  };

  if (books === null) {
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
            لا توجد مجموعات مقترحة حالياً — كل الكتب إما مفردة أو مرتبطة بالفعل.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-soft">
            {groups.length} مجموعة مقترحة من أصل {books.length} كتاب. المقترح يعتمد على تطابق العنوان والمؤلف
            بعد تجاهل التشكيل، فالمراجعة ضرورية.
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
                      {group.author_ar} · {editionLabel(group.books.length)}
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
                    <li key={book.id}>
                      <label className="flex cursor-pointer items-center gap-3 p-2 hover:bg-gray-50">
                        <input
                          type="checkbox"
                          className="h-4 w-4 shrink-0 accent-brand"
                          checked={chosen.has(book.id)}
                          onChange={() => toggle(group.key, book.id)}
                        />
                        <BookCover
                          src={book.cover_image}
                          alt={book.title_ar}
                          className="h-11 w-8 shrink-0 overflow-hidden rounded"
                        />
                        <span className="min-w-0 flex-1">
                          <span dir="auto" className="block truncate text-sm font-semibold text-ink">
                            {book.publisher_ar || book.title_ar}
                          </span>
                          <span className="block truncate text-xs text-soft">
                            {book.pages ? `${book.pages} صفحة · ` : ''}
                            {formatPrice(book.price)}
                            {book.work_id ? ' · مرتبطة' : ''}
                          </span>
                        </span>
                        <Link
                          to={`/admin/books/${book.id}/edit`}
                          className="shrink-0 text-xs font-semibold text-brand hover:underline"
                        >
                          تعديل
                        </Link>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
