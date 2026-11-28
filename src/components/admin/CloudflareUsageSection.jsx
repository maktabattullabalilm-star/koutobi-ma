import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { UsageCost, UsageMetric, UsageQuotas, UsageSetup } from './UsageParts';
import {
  COST_LABELS,
  estimateCost,
  fetchCloudflareUsage,
  formatBytes,
  formatCount,
  formatMilliseconds,
  quotaStatus,
} from '../../lib/cloudflareUsage';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';

export default function CloudflareUsageSection() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [usage, setUsage] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      setUsage(await fetchCloudflareUsage(token));
    } catch (err) {
      setError(err?.message || 'تعذّر تحميل بيانات الاستهلاك');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const quotas = useMemo(() => quotaStatus(usage), [usage]);
  const estimate = useMemo(() => estimateCost(usage), [usage]);
  const operations = useMemo(
    () => Object.entries(usage?.r2?.operations || {}).sort((a, b) => b[1] - a[1]),
    [usage]
  );

  return (
    <section aria-labelledby="usage-cloudflare-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="usage-cloudflare-title" className="text-base font-bold text-ink">
          Cloudflare — العامل وR2
        </h2>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? <Spinner className="size-4" /> : 'تحديث'}
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="card h-24 animate-pulse bg-gray-100" />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-md border border-danger/30 bg-rose-50 px-4 py-3 text-sm text-danger"
        >
          <p className="font-bold">تعذّر تحميل بيانات Cloudflare</p>
          <p className="mt-1 leading-6">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={load}>
            إعادة المحاولة
          </Button>
        </div>
      ) : !usage?.configured ? (
        <UsageSetup service="cloudflare" reason={usage?.reason} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-soft">
            <span>آخر 30 يوماً:</span>
            <span dir="ltr">
              {usage.window?.from} → {usage.window?.to}
            </span>
            <span className="text-gray-400">·</span>
            <span>آخر تحديث: {new Date(usage.generatedAt).toLocaleString('ar-MA')}</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <UsageMetric
              label="طلبات Worker"
              value={formatCount(usage.worker?.requests)}
              hint={`${formatCount(usage.worker?.errors)} خطأ`}
            />
            <UsageMetric
              label="زمن المعالجة"
              value={formatMilliseconds(usage.worker?.cpuTimeMs)}
              hint="CPU فعلي"
            />
            <UsageMetric
              label="مساحة R2"
              value={formatBytes(usage.r2?.storageBytes)}
              hint={`${formatCount(usage.r2?.objectCount)} ملف`}
            />
            <UsageMetric
              label="تنزيل من R2"
              value={formatBytes(usage.r2?.bytesDownload)}
              hint={`${formatBytes(usage.r2?.bytesUpload)} رفع`}
            />
            <UsageMetric label="عمليات R2 (A)" value={formatCount(usage.r2?.classA)} hint="كتابة وإدراج" />
            <UsageMetric label="عمليات R2 (B)" value={formatCount(usage.r2?.classB)} hint="قراءة" />
            <UsageMetric label="بيانات مستجابة من Worker" value={formatBytes(usage.worker?.bytes)} />
            <UsageMetric
              label="تكلفة تقديرية"
              value={`$${estimate.totalUsd.toFixed(2)}`}
              hint="تقدير تقريبي، لا فاتورة Cloudflare"
            />
          </div>

          <UsageQuotas quotas={quotas} />

          <div className="grid gap-5 lg:grid-cols-2">
            <UsageCost
              lines={estimate.lines}
              total={estimate.totalUsd}
              labels={COST_LABELS}
              note="الحساب على ما زاد عن الحد المجاني حسب أسعار الدفع لكل استخدام المعلنة. قد تختلف الفاتورة الفعلية حسب خطة الحساب."
            />
            <Card className="border-line/60 p-5">
              <h2 className="text-sm font-bold text-ink">عمليات المجلد حسب النوع</h2>
              {operations.length ? (
                <div className="mt-3 max-h-72 overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-white text-xs text-soft">
                      <tr>
                        <th className="py-1.5 text-start font-medium">العملية</th>
                        <th className="py-1.5 text-end font-medium">الطلبات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {operations.map(([name, count]) => (
                        <tr key={name} className="border-t border-line/60">
                          <td dir="ltr" className="py-1.5 text-start text-soft">
                            {name}
                          </td>
                          <td className="py-1.5 text-end font-bold tabular-nums text-ink">
                            {formatCount(count)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-3 text-sm text-soft">لا توجد عمليات مسجّلة في هذه الفترة.</p>
              )}
            </Card>
          </div>
        </div>
      )}
    </section>
  );
}
