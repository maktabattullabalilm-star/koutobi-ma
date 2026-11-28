import StatusPill from './StatusPill';
import { Card } from '@/components/ui/card';

const PILL_TONE = { green: 'green', amber: 'amber', danger: 'red' };
const BAR_CLASS = { green: 'bg-brand', amber: 'bg-amber-500', danger: 'bg-danger' };

export function UsageMetric({ label, value, hint }) {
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

export function UsageSetup({ service, reason }) {
  const missingTarget = reason === 'missing-target';
  const cloudflare = service === 'cloudflare';
  return (
    <Card className="mx-auto max-w-2xl border-line/60 p-6 text-start">
      <h2 className="text-base font-bold text-ink">الخدمة غير مفعّلة بعد</h2>
      <p className="mt-2 text-sm leading-7 text-soft">
        {missingTarget
          ? 'معرّفات الحساب أو المشروع غير مضبوطة في إعدادات النشر.'
          : cloudflare
            ? 'لم يُضبط مفتاح قراءة إحصاءات Cloudflare بعد.'
            : 'لم يُضبط مفتاح قراءة إحصاءات Supabase بعد.'}
      </p>
      <ol className="mt-3 list-decimal space-y-1 ps-5 text-sm leading-7 text-soft" dir="ltr">
        <li>
          {cloudflare
            ? 'Create a Cloudflare token with Account → Analytics: Read.'
            : 'Create a Supabase scoped token with analytics_usage_read + infra_disk_config_read.'}
        </li>
        <li>
          <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs">
            npx wrangler secret put {cloudflare ? 'CF_USAGE_TOKEN' : 'SUPABASE_MANAGEMENT_TOKEN'} --config
            .wrangler.client.jsonc
          </code>
        </li>
        <li>Redeploy the Worker, then reopen this page.</li>
      </ol>
    </Card>
  );
}

export function UsageQuotas({ quotas }) {
  return (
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
                {q.displayUsed || q.used} / {q.displayLimit || q.limit}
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
  );
}

export function UsageCost({ lines, total, note, labels }) {
  return (
    <Card className="border-line/60 p-5">
      <h2 className="text-sm font-bold text-ink">تفصيل التكلفة التقديرية</h2>
      <ul className="mt-3 space-y-2 text-sm text-soft">
        {lines.map((line) => (
          <li key={line.key} className="flex items-center justify-between gap-3">
            <span>{labels[line.key]}</span>
            <bdi dir="ltr" className="tabular-nums text-ink">
              ${line.usd.toFixed(2)}
            </bdi>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] leading-6 text-soft">{note}</p>
      <p className="mt-1 text-xs font-bold text-ink">
        الإجمالي التقديري: <bdi dir="ltr">${total.toFixed(2)}</bdi>
      </p>
    </Card>
  );
}
