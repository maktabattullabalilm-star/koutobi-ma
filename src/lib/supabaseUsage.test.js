import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiGet = vi.fn(async () => ({}));
vi.mock('./apiClient', () => ({ apiGet }));

const { estimateSupabaseCost, fetchSupabaseUsage, formatBytes, SUPABASE_FREE, supabaseQuotaStatus } =
  await import('./supabaseUsage');

const SAMPLE = {
  configured: true,
  requests: { rest: 7887, auth: 841, realtime: 0, storage: 0 },
  disk: { sizeBytes: 8 * 1024 ** 3, usedBytes: 4 * 1024 ** 3 },
  snapshot: {
    databaseBytes: 600 * 1024 ** 2,
    storageBytes: 2 * 1024 ** 3,
    authUsers: 12,
    books: 461,
    orders: 9,
  },
};

beforeEach(() => apiGet.mockClear());

describe('Supabase usage client', () => {
  it('calls the admin endpoint', async () => {
    await fetchSupabaseUsage('jwt-1');
    expect(apiGet).toHaveBeenCalledWith('/api/supabase-usage', 'jwt-1');
  });

  it('computes quotas against the free allowances', () => {
    const quotas = supabaseQuotaStatus(SAMPLE);
    expect(quotas.find((q) => q.key === 'database')).toMatchObject({ percent: 120, tone: 'danger' });
    expect(quotas.find((q) => q.key === 'storage')).toMatchObject({ percent: 200, tone: 'danger' });
    expect(quotas.find((q) => q.key === 'disk')).toMatchObject({ percent: 50, tone: 'green' });
    expect(quotas[0].displayUsed).toContain('م.ب');
    expect(SUPABASE_FREE.storageBytes).toBe(1024 ** 3);
  });

  it('estimates only storage overage, never invents egress/compute', () => {
    const estimate = estimateSupabaseCost(SAMPLE);
    expect(estimate.lines).toHaveLength(1);
    expect(estimate.lines[0].key).toBe('storage');
    expect(estimate.totalUsd).toBeCloseTo(0.0213, 4);
    expect(formatBytes(0)).toContain('بايت');
  });
});
