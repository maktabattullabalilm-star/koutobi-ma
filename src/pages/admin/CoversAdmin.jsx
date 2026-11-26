import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/Toast';
import { adminGetBooks, uploadR2File } from '../../lib/admin';
import { buildCoverVariants, coverVariantUrl, blobToBase64 } from '../../lib/images';
import { R2_PREFIX } from '../../lib/constants';
import PageHeader from '../../components/admin/PageHeader';
import { Button } from '@/components/ui/button';
import { IconImage } from '../../components/icons';

/**
 * Upgrade existing covers to 400/800/1200 WebP variants (1.3.6).
 *
 * Covers uploaded before 1.3.6 only have their single original, so the
 * storefront silently serves that file. This page re-encodes them in the same
 * browser pipeline as a fresh upload. Every step is idempotent: variant keys
 * are derived from the original, so re-running just overwrites.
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
  const [loading, setLoading] = useState(true);
  const [upgrading, setUpgrading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [failures, setFailures] = useState([]);
  const [upgraded, setUpgraded] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setBooks(await adminGetBooks());
    } catch (err) {
      show(err.message || 'تعذّر تحميل الكتب', 'error');
    } finally {
      setLoading(false);
    }
  }, [show]);

  useEffect(() => {
    load();
  }, [load]);

  const targets = useMemo(() => (books || []).filter((b) => coverKeyOf(b.cover_image)), [books]);

  const upgradeAll = async () => {
    if (upgrading) return;
    setUpgrading(true);
    setFailures([]);
    setUpgraded(0);
    setProgress({ done: 0, total: targets.length });
    // Local counter: the state setter's value is stale inside this async loop.
    let done = 0;
    let failed = 0;
    try {
      for (const book of targets) {
        const key = coverKeyOf(book.cover_image);
        try {
          const blob = await fetchCoverBlob(key, token);
          const variants = await buildCoverVariants(blob);
          if (!variants.length) {
            throw new Error('تعذّر إنشاء النسخ المصغّرة (WebP غير مدعوم)');
          }
          const payload = [];
          for (const variant of variants) {
            payload.push({
              width: variant.width,
              type: 'image/webp',
              base64: await blobToBase64(variant.blob),
            });
          }
          // The upload handler derives the variant keys from the original key
          // it creates, so the name must reproduce that original key's stem.
          const saved = await uploadR2File(
            {
              name: key.replace(/^covers\//, '').replace(/\.[^.]+$/, ''),
              type: 'image/webp',
              base64: await blobToBase64(blob),
            },
            token,
            payload
          );
          if (!(saved.variants || []).length) throw new Error('لم تُحفظ النسخ');
          done += 1;
          setUpgraded(done);
        } catch (err) {
          failed += 1;
          setFailures((list) => [...list, { title: book.title_ar, message: err.message }]);
        } finally {
          setProgress((p) => ({ ...p, done: p.done + 1 }));
        }
      }
      show(
        failed
          ? `تمت ترقية ${done} صورة وتعذّرت ${failed}`
          : done
            ? `تمت ترقية ${done} غلافاً`
            : 'لا توجد أغلفة بحاجة إلى ترقية'
      );
    } finally {
      setUpgrading(false);
      load();
    }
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
              {loading ? 'جارٍ التحميل…' : `${targets.length} كتاباً بغلاف من مكتبة R2`}
            </p>
          </div>
          <Button onClick={upgradeAll} disabled={upgrading || loading || targets.length === 0}>
            <IconImage width={16} height={16} />
            {upgrading ? `جارٍ الترقية… ${progress.done}/${progress.total}` : 'ترقية كل الأغلفة'}
          </Button>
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
              const key = coverKeyOf(book.cover_image);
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
                  <td className="px-3 py-2 text-xs text-soft">
                    {key && coverVariantUrl(book.cover_image, 400) ? 'جاهز للتوليد' : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
