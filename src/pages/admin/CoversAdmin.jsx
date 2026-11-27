import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/Toast';
import { ADMIN_LIST_PAGE_SIZE, adminGetBooks, hasCoverVariants, uploadCoverVariants } from '../../lib/admin';
import { buildCoverVariants, coverVariantUrl, blobToBase64, VARIANT_SKIP_MESSAGES } from '../../lib/images';
import { R2_PREFIX } from '../../lib/constants';
import PageHeader from '../../components/admin/PageHeader';
import AdminPagination from '../../components/admin/AdminPagination';
import { Button } from '@/components/ui/button';
import { IconImage } from '../../components/icons';

/**
 * Upgrade existing covers to 400/800/1200 WebP variants (1.3.6).
 *
 * Covers uploaded before 1.3.6 only have their single original, so the
 * storefront serves that file. This page re-encodes them in the same browser
 * pipeline as a fresh upload and stores ONLY the variants via
 * `/api/cover-variants` — the book keeps its existing cover URL.
 *
 * Each cover is probed first, so re-running it upgrades nothing twice.
 *
 * The bytes are read through `/api/cover-source` (same-origin) because the
 * public r2.dev bucket sends no CORS headers, which would taint the canvas.
 */
function coverKeyOf(url) {
  if (!url) return null;
  const marker = `/${R2_PREFIX}`;
  if (!String(url).includes(marker)) return null;
  return R2_PREFIX + String(url).split(marker)[1].split('?')[0];
}

async function fetchCoverBlob(key, token) {
  const res = await fetch(`/api/cover-source?key=${encodeURIComponent(key)}`, {
    headers: { Authorization: `Bearer ${token || ''}` },
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.error || `تعذّر قراءة الصورة (${res.status})`);
  }
  return res.blob();
}

export default function CoversAdmin() {
  const { session } = useAuth();
  const { show } = useToast();
  const token = session?.access_token;
  const [books, setBooks] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [upgrading, setUpgrading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [failures, setFailures] = useState([]);
  const [status, setStatus] = useState({}); // book.id -> 'done' | 'failed' | 'small:238' | 'skip:reason'
  const abortRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminGetBooks({ page, pageSize: ADMIN_LIST_PAGE_SIZE });
      setBooks(rows);
      setTotal(rows.total ?? rows.length);
    } catch (err) {
      show(err.message || 'تعذّر تحميل الكتب', 'error');
    } finally {
      setLoading(false);
    }
  }, [show, page]);

  useEffect(() => {
    load();
  }, [load]);

  const targets = useMemo(() => (books || []).filter((b) => coverKeyOf(b.cover_image)), [books]);

  const markDone = useCallback(
    async (list) => {
      const flags = await Promise.all(
        list.map((b) => hasCoverVariants(coverKeyOf(b.cover_image), token).catch(() => false))
      );
      setStatus((prev) => {
        const next = { ...prev };
        list.forEach((b, i) => {
          if (flags[i]) next[b.id] = 'done';
        });
        return next;
      });
    },
    [token]
  );

  useEffect(() => {
    if (targets.length) markDone(targets);
  }, [targets, markDone]);

  /**
   * Upgrade one list of books. Returns the counters; shared by the per-page
   * button and the all-pages run. Honours `abortRef` between covers.
   */
  const runUpgrade = async (list, { totalForProgress = list.length } = {}) => {
    setFailures([]);
    setProgress({ done: 0, total: totalForProgress });
    // Local counters: the state setters' values are stale inside this async loop.
    let done = 0;
    let failed = 0;
    let skipped = 0;
    let processed = 0;
    for (const book of list) {
      if (abortRef.current) break;
      const key = coverKeyOf(book.cover_image);
      processed += 1;
      try {
        const blob = await fetchCoverBlob(key, token);
        const built = await buildCoverVariants(blob);
        if (!built.variants.length) {
          // "Too small" is a correct outcome, not a failure: a 238px cover has
          // nothing to shrink. Report it as skipped with the real reason.
          const reason = built.skipped || 'unknown';
          skipped += 1;
          setStatus((s) => ({
            ...s,
            [book.id]: reason === 'too-small' ? `small:${built.sourceWidth}` : `skip:${reason}`,
          }));
          if (reason !== 'too-small') {
            setFailures((fl) => [
              ...fl,
              {
                title: book.title_ar,
                message: VARIANT_SKIP_MESSAGES[reason] || VARIANT_SKIP_MESSAGES.unknown,
              },
            ]);
          }
          continue;
        }
        const payload = [];
        for (const variant of built.variants) {
          payload.push({
            width: variant.width,
            type: 'image/webp',
            base64: await blobToBase64(variant.blob),
          });
        }
        // Writes ONLY the -400/-800.webp objects for this existing key.
        await uploadCoverVariants(key, payload, token);
        done += 1;
        setStatus((s) => ({ ...s, [book.id]: 'done' }));
      } catch (err) {
        failed += 1;
        setStatus((s) => ({ ...s, [book.id]: 'failed' }));
        setFailures((fl) => [...fl, { title: book.title_ar, message: err.message }]);
      } finally {
        setProgress((p) => ({ ...p, done: p.done + 1 }));
      }
    }
    return { done, failed, skipped, processed };
  };

  const summarize = ({ done, failed, skipped }) => {
    const parts = [`${done} مُرقّى`];
    if (skipped) parts.push(`${skipped} صغيرة/متخطّاة`);
    if (failed) parts.push(`${failed} تعذّرت`);
    show(parts.join(' · '));
  };

  const upgradePage = async () => {
    if (upgrading) return;
    // Only covers that have no variants yet — re-running is a real no-op.
    const queue = targets.filter((b) => status[b.id] !== 'done');
    if (!queue.length) {
      show('كل الأغلفة مُرقّاة بالفعل');
      return;
    }
    abortRef.current = false;
    setUpgrading(true);
    try {
      summarize(await runUpgrade(queue));
    } finally {
      setUpgrading(false);
      load();
    }
  };

  /** Walk every page so the whole catalogue is covered, not just what is shown. */
  const upgradeAllPages = async () => {
    if (upgrading) return;
    abortRef.current = false;
    setUpgrading(true);
    const totals = { done: 0, failed: 0, skipped: 0 };
    try {
      const first = await adminGetBooks({ page: 1, pageSize: ADMIN_LIST_PAGE_SIZE });
      const count = first.total ?? first.length;
      const pages = Math.max(1, Math.ceil(count / ADMIN_LIST_PAGE_SIZE));
      let seen = 0;
      for (let p = 1; p <= pages; p += 1) {
        if (abortRef.current) break;
        const rows = p === 1 ? first : await adminGetBooks({ page: p, pageSize: ADMIN_LIST_PAGE_SIZE });
        const list = (rows || []).filter((b) => coverKeyOf(b.cover_image));
        setProgress({ done: seen, total: count });
        // Probe first: covers upgraded in an earlier run must not be fetched,
        // re-encoded and re-uploaded again.
        const flags = await Promise.all(
          list.map((b) => hasCoverVariants(coverKeyOf(b.cover_image), token).catch(() => false))
        );
        const pending = list.filter((_, i) => !flags[i]);
        flags.forEach((flag, i) => {
          if (flag) setStatus((s) => ({ ...s, [list[i].id]: 'done' }));
        });
        const result = pending.length
          ? await runUpgrade(pending, { totalForProgress: count })
          : { processed: 0, done: 0, failed: 0, skipped: 0 };
        seen += list.length;
        totals.done += result.done;
        totals.failed += result.failed;
        totals.skipped += result.skipped;
        setProgress({ done: seen, total: count });
      }
      show(
        abortRef.current
          ? `أُوقف عند ${seen} من ${count}`
          : `اكتمل: ${totals.done} مُرقّى` +
              (totals.skipped ? ` · ${totals.skipped} صغيرة/متخطّاة` : '') +
              (totals.failed ? ` · ${totals.failed} تعذّرت` : '')
      );
    } finally {
      setUpgrading(false);
      load();
    }
  };

  const stopRun = () => {
    abortRef.current = true;
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="ترقية أغلفة الكتب"
        description="إنشاء نسخ مصغّرة 400/800/1200 WebP للأغلفة القديمة حتى تُحمّل الصفحات بسرعة على الهاتف."
        crumbs={[{ label: 'لوحة التحكم', to: '/admin/dashboard' }, { label: 'ترقية الأغلفة' }]}
      />

      <div className="card border border-line/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-ink">الأغلفة المرشّحة</h2>
            <p className="mt-1 text-xs text-soft">
              {loading ? 'جارٍ التحميل…' : `${targets.length} من ${total} كتاباً بغلاف من مكتبة R2`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={upgradeAllPages}
              disabled={upgrading || loading || total === 0}
              title="يمر على كل صفحات الكتب (كل الفهرس)"
            >
              <IconImage width={16} height={16} />
              {upgrading ? `جارٍ الترقية… ${progress.done}/${progress.total}` : 'ترقية كل الأغلفة'}
            </Button>
            <Button
              variant="outline"
              onClick={upgradePage}
              disabled={upgrading || loading || !targets.length}
            >
              ترقية هذه الصفحة
            </Button>
            {upgrading && (
              <Button variant="ghost" onClick={stopRun}>
                إيقاف
              </Button>
            )}
          </div>
        </div>

        {upgrading && (
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full bg-brand transition-[width]"
              style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
            />
          </div>
        )}

        {failures.length > 0 && (
          <div className="mt-4 rounded-lg border border-danger/40 bg-rose-50 p-3">
            <p className="text-xs font-bold text-danger">تعذّرت {failures.length} صورة</p>
            <ul className="mt-2 space-y-1 text-xs text-ink">
              {failures.slice(0, 10).map((f) => (
                <li key={f.title}>
                  <bdi dir="auto">{f.title}</bdi> — {f.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mt-5 overflow-hidden rounded-lg border border-line">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs text-soft">
            <tr>
              <th className="px-3 py-2 text-start">الكتاب</th>
              <th className="px-3 py-2 text-start">الغلاف</th>
              <th className="px-3 py-2 text-start">نسخة 400</th>
            </tr>
          </thead>
          <tbody>
            {targets.map((book) => {
              const variant = coverVariantUrl(book.cover_image, 400);
              const state = status[book.id];
              return (
                <tr key={book.id} className="border-t border-line/60">
                  <td className="px-3 py-2">
                    <bdi dir="auto" className="block max-w-xs truncate">
                      {book.title_ar}
                    </bdi>
                  </td>
                  <td className="px-3 py-2 text-xs text-soft">
                    <a
                      href={book.cover_image}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="underline hover:text-brand"
                    >
                      الأصل
                    </a>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {!variant ? (
                      <span className="text-soft">—</span>
                    ) : typeof state === 'string' && state.startsWith('small:') ? (
                      <span className="text-soft">— صغيرة ({state.slice(6)}px)</span>
                    ) : typeof state === 'string' && state.startsWith('skip:') ? (
                      <span className="text-danger">
                        {VARIANT_SKIP_MESSAGES[state.slice(5)] || VARIANT_SKIP_MESSAGES.unknown}
                      </span>
                    ) : state === 'done' ? (
                      <span className="font-bold text-emerald-700">✓ مُرقّى</span>
                    ) : state === 'failed' ? (
                      <span className="font-bold text-danger">تعذّرت</span>
                    ) : (
                      <span className="text-soft">بانتظار الترقية</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <AdminPagination
        page={page}
        totalPages={Math.max(1, Math.ceil(total / ADMIN_LIST_PAGE_SIZE))}
        onChange={setPage}
        label="صفحات الأغلفة"
      />
    </div>
  );
}
