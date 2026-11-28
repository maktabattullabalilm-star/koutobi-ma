import { apiGet } from './apiClient';
import { formatBytes, formatCount } from './cloudflareUsage';

/** browser → Worker: admin-only Supabase usage readout. */
export function fetchSupabaseUsage(accessToken) {
  return apiGet('/api/supabase-usage', accessToken);
}

const GB = 1024 ** 3;

/** Published free-plan allowances; the invoice remains authoritative. */
export const SUPABASE_FREE = {
  databaseBytes: 500 * 1024 ** 2,
  storageBytes: 1 * GB,
};

export function supabaseQuotaStatus(usage) {
  const snapshot = usage?.snapshot || {};
  const disk = usage?.disk || {};
  const entries = [
    {
      key: 'database',
      label: 'حجم قاعدة البيانات',
      used: snapshot.databaseBytes,
      limit: SUPABASE_FREE.databaseBytes,
      displayUsed: formatBytes(snapshot.databaseBytes),
      displayLimit: formatBytes(SUPABASE_FREE.databaseBytes),
    },
    {
      key: 'storage',
      label: 'تخزين الملفات',
      used: snapshot.storageBytes,
      limit: SUPABASE_FREE.storageBytes,
      displayUsed: formatBytes(snapshot.storageBytes),
      displayLimit: formatBytes(SUPABASE_FREE.storageBytes),
    },
    {
      key: 'disk',
      label: 'مساحة القرص المستخدمة',
      used: disk.usedBytes,
      limit: disk.sizeBytes || 1,
      displayUsed: formatBytes(disk.usedBytes),
      displayLimit: formatBytes(disk.sizeBytes),
    },
  ];
  return entries.map((entry) => {
    const percent = Math.round((Number(entry.used || 0) / Number(entry.limit || 1)) * 100);
    return {
      ...entry,
      percent,
      tone: percent >= 100 ? 'danger' : percent >= 80 ? 'amber' : 'green',
    };
  });
}

/**
 * Rough overage estimate for Storage only (published rate). Database compute,
 * egress and MAU are plan-level and cannot be derived from these endpoints,
 * so they are deliberately not invented here.
 */
export function estimateSupabaseCost(usage) {
  const storageBytes = Number(usage?.snapshot?.storageBytes || 0);
  const overGb = Math.max(0, storageBytes - SUPABASE_FREE.storageBytes) / GB;
  const usd = overGb * 0.0213;
  return { lines: [{ key: 'storage', usd }], totalUsd: usd };
}

export const SUPABASE_COST_LABELS = { storage: 'تخزين الملفات (ما زاد عن الحد)' };

export { formatCount, formatBytes };
