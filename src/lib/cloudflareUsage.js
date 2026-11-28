import { apiGet } from './apiClient';

/** browser → Worker: admin-only Cloudflare usage readout. */
export function fetchCloudflareUsage(accessToken) {
  return apiGet('/api/cloudflare-usage', accessToken);
}

const NUMBER = new Intl.NumberFormat('ar-MA');

export function formatCount(value) {
  return NUMBER.format(Math.round(Number(value) || 0));
}

/** Byte sizes in Arabic-labelled units (binary multiples, like the dashboard). */
export function formatBytes(value) {
  let bytes = Number(value) || 0;
  const units = ['بايت', 'ك.ب', 'م.ب', 'ج.ب', 'ت.ب'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024;
    i += 1;
  }
  const digits = i === 0 || bytes >= 100 ? 0 : bytes >= 10 ? 1 : 2;
  return `${NUMBER.format(Number(bytes.toFixed(digits)))} ${units[i]}`;
}

export function formatMilliseconds(ms) {
  const value = Number(ms) || 0;
  if (value < 1000) return `${NUMBER.format(Math.round(value))} ملّي ثانية`;
  if (value < 60000) return `${NUMBER.format(Number((value / 1000).toFixed(1)))} ثانية`;
  return `${NUMBER.format(Number((value / 60000).toFixed(1)))} دقيقة`;
}

/**
 * Published pay-as-you-go rates, used only for a clearly-labelled estimate.
 * The analytics token cannot see which plan the account is on, so we show the
 * overage rates and the included free allowances separately.
 */
export const RATES = {
  workerRequestsPerMillion: 0.5,
  workerCpuMs: 0.000002,
  r2StorageGbMonth: 0.015,
  r2ClassAPerMillion: 4.5,
  r2ClassBPerMillion: 0.36,
  free: {
    workerRequests: 10_000_000,
    workerCpuMs: 30_000_000,
    r2StorageGb: 10,
    classA: 1_000_000,
    classB: 10_000_000,
  },
};

const GB = 1024 ** 3;

/** Cost estimate in USD for the 30-day window; each line is an overage. */
export function estimateCost(usage) {
  const worker = usage?.worker || {};
  const r2 = usage?.r2 || {};
  const over = (used, allowance) => Math.max(0, Number(used) - allowance);
  const lines = [
    {
      key: 'workerRequests',
      usd: (over(worker.requests, RATES.free.workerRequests) / 1e6) * RATES.workerRequestsPerMillion,
    },
    { key: 'workerCpu', usd: over(worker.cpuTimeMs, RATES.free.workerCpuMs) * RATES.workerCpuMs },
    {
      key: 'r2Storage',
      usd: (over(r2.storageBytes, RATES.free.r2StorageGb * GB) / GB) * RATES.r2StorageGbMonth,
    },
    { key: 'r2ClassA', usd: (over(r2.classA, RATES.free.classA) / 1e6) * RATES.r2ClassAPerMillion },
    { key: 'r2ClassB', usd: (over(r2.classB, RATES.free.classB) / 1e6) * RATES.r2ClassBPerMillion },
  ];
  return { lines, totalUsd: lines.reduce((sum, line) => sum + line.usd, 0) };
}

/** Quota bars for the free allowances, with a warning above 80%. */
export function quotaStatus(usage) {
  const worker = usage?.worker || {};
  const r2 = usage?.r2 || {};
  const entries = [
    { key: 'workerRequests', label: 'طلبات Worker', used: worker.requests, limit: RATES.free.workerRequests },
    { key: 'workerCpu', label: 'زمن المعالجة', used: worker.cpuTimeMs, limit: RATES.free.workerCpuMs },
    { key: 'r2Storage', label: 'مساحة R2', used: r2.storageBytes, limit: RATES.free.r2StorageGb * GB },
    { key: 'classA', label: 'عمليات R2 من الفئة A', used: r2.classA, limit: RATES.free.classA },
    { key: 'classB', label: 'عمليات R2 من الفئة B', used: r2.classB, limit: RATES.free.classB },
  ];
  return entries.map((entry) => {
    const percent = Math.round((Number(entry.used || 0) / entry.limit) * 100);
    return {
      ...entry,
      percent,
      tone: percent >= 100 ? 'danger' : percent >= 80 ? 'amber' : 'green',
    };
  });
}

export const COST_LABELS = {
  workerRequests: 'طلبات Worker',
  workerCpu: 'زمن معالجة Worker',
  r2Storage: 'تخزين R2',
  r2ClassA: 'عمليات R2 (A)',
  r2ClassB: 'عمليات R2 (B)',
};
