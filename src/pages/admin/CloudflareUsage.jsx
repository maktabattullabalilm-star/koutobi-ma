import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import PageHeader from '../../components/admin/PageHeader';
import StatusPill from '../../components/admin/StatusPill';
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

const PILL_TONE = { green: 'green', amber: 'amber', danger: 'red' };
const BAR_CLASS = { green: 'bg-brand', amber: 'bg-amber-500', danger: 'bg-danger' };

function Metric({ label, value, hint }) {
  return (
    <Card className="border-line/60 p-4">
      <div className="text-xs font-medium text-soft">{label}</div>
      <div dir="auto" className="mt-1 text-xl font-bold tabular-nums text-ink">
        {value}
      </div>
      {hint && <div className="mt-0.5 text-[11px] text-soft">{hint}</div>}
    </Card>
  );
}

function SetupNotice({ reason }) {
  return (
    <Card className="mx-auto max-w-2xl border-line/60 p-6 text-start">
      <h2 className="text-base font-bold text-ink">الخدمة غير مفعّلة بعد</h2>
      <p className="mt-2 text-sm leading-7 text-soft">
        {reason === 'missing-target'
          ? 'معرّفات الحساب أو العامل أو المجلد غير مضبوطة في إعدادات النشر.'
          : 'لم يُضبط مفتاح قراءة إحصاءات Cloudflare بعد.'}
      </p>
      <ol className="mt-3 list-decimal space-y-1 ps-5 text-sm leading-7 text-soft" dir="ltr">
        <li>Create an API token with Account → Analytics: Read.</li>
        <li>
          <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs">
            npx wrangler secret put CF_USAGE_TOKEN --config .wrangler.client.jsonc
          </code>
        </li>
        <li>Redeploy the Worker, then reopen this page.</li>
      </ol>
    </Card>
  );
}

export default function CloudflareUsage() {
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
    <div>
      <PageHeader
        title="استهلاك Cloudflare"
        description="طلبات العامل ومساحة R2 وعملياته خلال آخر 30 يوماً، مع تقدير للتكلفة وتنبيهات الحدود المجانية."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            {loading ? <Spinner className="size-4" /> : 'تحديث'}
          </Button>
        }
      />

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
          <p className="font-bold">تعذّر تحميل بيانات الاستهلاك</p>
          <p className="mt-1 leading-6">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={load}>
            إعادة المحاولة
          </Button>
        </div>
      ) : !usage?.configured ? (
        <SetupNotice reason={usage?.reason} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-soft">
            <StatusPill tone="blue">آخر 30 يوماً</StatusPill>
            <span dir="ltr">
              {usage.window?.from} → {usage.window?.to}
            </span>
            <span className="text-gray-400">·</span>
            <span>آخر تحديث: {new Date(usage.generatedAt).toLocaleString('ar-MA')}</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label="طلبات Worker"
              value={formatCount(usage.worker?.requests)}
              hint={`${formatCount(usage.worker?.errors)} خطأ`}
            />
            <Metric
              label="زمن المعالجة"
              value={formatMilliseconds(usage.worker?.cpuTimeMs)}
              hint="CPU فعلي"
            />
            <Metric
              label="مساحة R2"
              value={formatBytes(usage.r2?.storageBytes)}
              hint={`${formatCount(usage.r2?.objectCount)} ملف`}
            />
            <Metric
              label="تنزيل من R2"
              value={formatBytes(usage.r2?.bytesDownload)}
              hint={`${formatBytes(usage.r2?.bytesUpload)} رفع`}
            />
            <Metric label="عمليات R2 (A)" value={formatCount(usage.r2?.classA)} hint="كتابة وإدراج" />
            <Metric label=" عمليات R2 (B)" value={formatCount(usage.r2?.classB)} hint="قراءة" />
            <Metric label="بيانات مستجابة من Worker" value={formatBytes(usage.worker?.bytes)} />
            <Metric
              label="تكلفة تقديرية"
              value={`$${estimate.totalUsd.toFixed(2)}`}
              hint="تقدير تقريبي، لا فاتورة Cloudflare"
            />
          </div>

          <Card className="border-line/60 p-5">
            <h2 className="text-sm font-bold text-ink">الحدود المجانية</h2>
            <div className="mt-4 space-y-4">
              {quotas.map((q) => (
                <div key={q.key}>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-medium text-ink">
                      {q.label}
                      <StatusPill tone={PILL_TONE[q.tone]}>{q.percent}٪</StatusPill>
                    </span>
                    <span className="tabular-nums text-soft">
                      {formatCount(q.used)} / {formatCount(q.limit)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full ${BAR_CLASS[q.tone]}`}
                      style={{ width: `${Math.min(100, q.percent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="border-line/60 p-5">
              <h2 className="text-sm font-bold text-ink">تفصيل التكلفة التقديرية</h2>
              <ul className="mt-3 space-y-2 text-sm text-soft">
                {estimate.lines.map((line) => (
                  <li key={line.key} className="flex items-center justify-between gap-3">
                    <span>{COST_LABELS[line.key]}</span>
                    <bdi dir="ltr" className="tabular-nums text-ink">
                      ${line.usd.toFixed(2)}
                    </bdi>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[11px] leading-6 text-soft">
                الحساب على ما زاد عن الحد المجاني حسب أسعار الدفع لكل استخدام المعلنة. قد تختلف الفاتورة
                الفعلية حسب خطة الحساب.
              </p>
            </Card>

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
    </div>
  );
}
