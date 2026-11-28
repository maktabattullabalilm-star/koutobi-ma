import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { UsageCost, UsageMetric, UsageQuotas, UsageSetup } from './UsageParts';
import {
  estimateSupabaseCost,
  fetchSupabaseUsage,
  formatBytes,
  formatCount,
  SUPABASE_COST_LABELS,
  supabaseQuotaStatus,
} from '../../lib/supabaseUsage';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';

export default function SupabaseUsageSection() {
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
      setUsage(await fetchSupabaseUsage(token));
    } catch (err) {
      setError(err?.message || 'تعذّر تحميل بيانات الاستهلاك');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const quotas = useMemo(() => supabaseQuotaStatus(usage), [usage]);
  const estimate = useMemo(() => estimateSupabaseCost(usage), [usage]);
  const counts = useMemo(() => {
    const s = usage?.snapshot || {};
    return [
      ['كتب', s.books],
      ['طلبات', s.orders],
      ['ملفات تعريف', s.profiles],
      ['مستخدمون', s.authUsers],
    ].filter(([, value]) => value != null);
  }, [usage]);

  return (
    <section aria-labelledby="usage-supabase-title" className="border-t border-line/70 pt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="usage-supabase-title" className="text-base font-bold text-ink">
          Supabase — قاعدة البيانات والواجهات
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
          <p className="font-bold">تعذّر تحميل بيانات Supabase</p>
          <p className="mt-1 leading-6">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={load}>
            إعادة المحاولة
          </Button>
        </div>
      ) : !usage?.configured ? (
        <UsageSetup service="supabase" reason={usage?.reason} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-soft">
            <span>{usage.window?.days || 0} يوماً:</span>
            <span dir="ltr">
              {usage.window?.from} → {usage.window?.to}
            </span>
            <span className="text-gray-400">·</span>
            <span>آخر تحديث: {new Date(usage.generatedAt).toLocaleString('ar-MA')}</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <UsageMetric label="طلبات REST" value={formatCount(usage.requests?.rest)} />
            <UsageMetric label="طلبات المصادقة" value={formatCount(usage.requests?.auth)} />
            <UsageMetric label="طلبات Realtime" value={formatCount(usage.requests?.realtime)} />
            <UsageMetric label="طلبات التخزين" value={formatCount(usage.requests?.storage)} />
            <UsageMetric label="حجم قاعدة البيانات" value={formatBytes(usage.snapshot?.databaseBytes)} />
            <UsageMetric
              label="تخزين الملفات"
              value={formatBytes(usage.snapshot?.storageBytes)}
              hint="الملفات النشطة"
            />
            <UsageMetric label="مستخدمون" value={formatCount(usage.snapshot?.authUsers)} />
            <UsageMetric
              label="القرص المستخدم"
              value={formatBytes(usage.disk?.usedBytes)}
              hint={`من ${formatBytes(usage.disk?.sizeBytes)}`}
            />
          </div>

          <UsageQuotas quotas={quotas} />

          <div className="grid gap-5 lg:grid-cols-2">
            <UsageCost
              lines={estimate.lines}
              total={estimate.totalUsd}
              labels={SUPABASE_COST_LABELS}
              note="تقدير تقريبي لتخزين الملفات فقط حسب الأسعار المعلنة. لا تتوفر بيانات egress أو حوسبة لكل مشروع عبر الواجهة البرمجية — الفاتورة هي المرجع النهائي."
            />
            <Card className="border-line/60 p-5">
              <h2 className="text-sm font-bold text-ink">عدد السجلات</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {counts.map(([label, value]) => (
                  <li key={label} className="flex items-center justify-between gap-3 text-soft">
                    <span>{label}</span>
                    <span className="font-bold tabular-nums text-ink">{formatCount(value)}</span>
                  </li>
                ))}
              </ul>
              {usage.disk?.sampledAt && (
                <p className="mt-3 text-[11px] text-soft">
                  عيّنة القرص: <bdi dir="ltr">{usage.disk.sampledAt}</bdi>
                </p>
              )}
            </Card>
          </div>
        </div>
      )}
    </section>
  );
}
