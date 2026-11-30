import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Save, Search, User, Building2 } from 'lucide-react';
import { adminGetDirectory, adminUpdateDirectoryBio } from '../../lib/admin';
import { authorPath, publisherPath } from '../../lib/directory';
import { useToast } from '../../components/Toast';
import PageHeader from '../../components/admin/PageHeader';
import MarkdownField from '../../components/admin/MarkdownField';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const KINDS = [
  { id: 'author', label: 'المؤلفون', icon: User, hint: 'نبذة تظهر أعلى صفحة المؤلف في المتجر.' },
  { id: 'publisher', label: 'الناشرون', icon: Building2, hint: 'نبذة تظهر أعلى صفحة الناشر في المتجر.' },
];

/**
 * Edit the intro blurb shown on each author / publisher hub page.
 *
 * Rows come from the canonical directory tables (the same names the book form suggests).
 * Book counts come from one aggregate RPC so this screen never scans the books table.
 */
export default function DirectoryAdmin() {
  const { show } = useToast();
  const [kind, setKind] = useState('author');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [draftBio, setDraftBio] = useState('');
  const [saving, setSaving] = useState(false);
  // Kept in a ref so `load` can reselect the same row without depending on state.
  const selectedRef = useRef(null);

  const load = useCallback(async (nextKind) => {
    setLoading(true);
    setError('');
    try {
      const list = await adminGetDirectory(nextKind);
      setRows(list);
      const chosen = list.find((row) => row.id === selectedRef.current) || list[0] || null;
      selectedRef.current = chosen?.id ?? null;
      setSelectedId(chosen?.id ?? null);
      setDraftBio(chosen?.bio || '');
    } catch (err) {
      setError(err.message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSearch('');
    load(kind);
  }, [kind, load]);

  const selected = useMemo(() => rows.find((row) => row.id === selectedId) || null, [rows, selectedId]);
  const filtered = useMemo(() => {
    const needle = search.trim();
    if (!needle) return rows;
    return rows.filter((row) => row.name_ar.includes(needle));
  }, [rows, search]);

  const pick = (row) => {
    selectedRef.current = row.id;
    setSelectedId(row.id);
    setDraftBio(row.bio || '');
  };

  const reset = () => load(kind);

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await adminUpdateDirectoryBio(kind, selected.id, draftBio);
      setRows((current) =>
        current.map((row) => (row.id === selected.id ? { ...row, bio: draftBio.trim() || null } : row))
      );
      show('تم حفظ النبذة ✓');
    } catch (err) {
      show(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const meta = KINDS.find((item) => item.id === kind);
  const publicPath = selected
    ? kind === 'author'
      ? authorPath(selected.name_ar)
      : publisherPath(selected.name_ar)
    : '';

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="المؤلفون والناشرون"
        description="أضف نبذة تظهر أعلى صفحة المؤلف أو الناشر في المتجر، إلى جانب كتبه."
        crumbs={[{ label: 'لوحة التحكم', to: '/admin/dashboard' }, { label: 'المؤلفون والناشرون' }]}
        actions={
          selected && (
            <Button asChild variant="outline">
              <a href={publicPath} target="_blank" rel="noreferrer noopener">
                <Eye size={16} /> معاينة الصفحة
              </a>
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {KINDS.map((item) => {
          const Icon = item.icon;
          return (
            <Button
              key={item.id}
              variant={item.id === kind ? 'default' : 'outline'}
              onClick={() => setKind(item.id)}
            >
              <Icon size={16} /> {item.label}
            </Button>
          );
        })}
      </div>

      <p className="mb-4 text-xs text-soft">{meta.hint}</p>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-danger/30 bg-rose-50 px-4 py-3 text-sm text-danger"
        >
          {error}
          <button type="button" onClick={reset} className="ms-2 font-bold underline">
            إعادة المحاولة
          </button>
        </div>
      ) : loading ? (
        <div className="py-16 text-center text-sm text-soft">جارٍ تحميل القائمة…</div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-line bg-gray-50 px-4 py-10 text-center text-sm text-soft">
          لا يوجد {kind === 'author' ? 'مؤلفون' : 'ناشرون'} في الدليل بعد. تُضاف الأسماء تلقائياً عند حفظ
          كتاب.
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="rounded-xl border border-line bg-white p-3">
            <label className="relative block">
              <Search
                size={15}
                className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-soft"
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث بالاسم…"
                className="pe-9"
                aria-label="البحث في الدليل"
              />
            </label>
            <ul className="mt-3 max-h-[28rem] space-y-1 overflow-y-auto">
              {filtered.map((row) => {
                const active = row.id === selectedId;
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => pick(row)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start transition ${
                        active ? 'bg-brand-pale ring-1 ring-brand/30' : 'hover:bg-gray-50'
                      }`}
                    >
                      <span
                        className={`min-w-0 truncate text-sm ${active ? 'font-bold text-brand' : 'text-ink'}`}
                      >
                        <bdi dir="auto">{row.name_ar}</bdi>
                      </span>
                      <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-soft">
                        {row.book_count}
                      </span>
                    </button>
                  </li>
                );
              })}
              {filtered.length === 0 && (
                <li className="px-3 py-6 text-center text-xs text-soft">لا نتائج مطابقة.</li>
              )}
            </ul>
          </aside>

          <section className="rounded-xl border border-line bg-white p-5">
            {selected ? (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div>
                    <h2 dir="auto" className="font-display text-xl font-bold text-ink">
                      {selected.name_ar}
                    </h2>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-soft">
                      <bdi dir="ltr">{selected.book_count}</bdi> كتاب
                    </p>
                  </div>
                </div>
                <MarkdownField
                  id="directory-bio"
                  label={`نبذة عن ${kind === 'author' ? 'المؤلف' : 'الناشر'}`}
                  hint="تظهر أعلى صفحته في المتجر فوق قائمة كتبه. اتركها فارغة لإخفائها."
                  value={draftBio}
                  onChange={setDraftBio}
                  rows={7}
                  className="min-h-[180px]"
                  placeholder="سيرة مختصرة: مولده، أبرز شيوخه، أشهر مؤلفاته…"
                  aria-label="نبذة"
                />
                <div className="mt-4 flex justify-end">
                  <Button onClick={save} disabled={saving}>
                    <Save size={16} /> {saving ? 'جارٍ الحفظ…' : 'حفظ النبذة'}
                  </Button>
                </div>
              </>
            ) : (
              <p className="py-10 text-center text-sm text-soft">اختر اسماً من القائمة لتعديل نبذته.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
