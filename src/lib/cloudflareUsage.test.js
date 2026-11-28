import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiGet = vi.fn(async () => ({}));
vi.mock('./apiClient', () => ({ apiGet }));

const {
  COST_LABELS,
  estimateCost,
  fetchCloudflareUsage,
  formatBytes,
  formatCount,
  formatMilliseconds,
  quotaStatus,
  RATES,
} = await import('./cloudflareUsage');

const SAMPLE = {
  configured: true,
  worker: { requests: 12_000_000, errors: 3, cpuTimeMs: 40_000_000, bytes: 1024 },
  r2: { storageBytes: 12 * 1024 ** 3, classA: 2_000_000, classB: 9_000_000, objectCount: 100 },
};

beforeEach(() => {
  apiGet.mockClear();
});

describe('Cloudflare usage client', () => {
  it('calls the admin endpoint with the session token', async () => {
    await fetchCloudflareUsage('jwt-123');
    expect(apiGet).toHaveBeenCalledWith('/api/cloudflare-usage', 'jwt-123');
  });

  it('formats Arabic numbers, bytes and durations', () => {
    expect(formatCount(1234)).toMatch(/[0-9\u0660-\u0669]/);
    expect(formatBytes(2 * 1024 ** 3)).toContain('ج.ب');
    expect(formatBytes(512)).toContain('بايت');
    expect(formatMilliseconds(1500)).toContain('ثانية');
    expect(formatMilliseconds(400)).toContain('ملّي ثانية');
  });

  it('estimates only the overage above the free allowances', () => {
    const { lines, totalUsd } = estimateCost(SAMPLE);
    expect(lines.map((l) => l.key)).toEqual(Object.keys(COST_LABELS));
    const requests = lines.find((l) => l.key === 'workerRequests');
    expect(requests.usd).toBeCloseTo(1, 5); // 2M over at $0.50/M
    const storage = lines.find((l) => l.key === 'r2Storage');
    expect(storage.usd).toBeCloseTo(0.03, 5); // 2 GB over at $0.015
    const classB = lines.find((l) => l.key === 'r2ClassB');
    expect(classB.usd).toBe(0); // under the 10M allowance
    expect(totalUsd).toBeGreaterThan(1);
  });

  it('marks quota bars green, amber and red at the right thresholds', () => {
    const quotas = quotaStatus(SAMPLE);
    expect(quotas.find((q) => q.key === 'workerRequests')).toMatchObject({ percent: 120, tone: 'danger' });
    expect(quotas.find((q) => q.key === 'r2Storage')).toMatchObject({ percent: 120, tone: 'danger' });
    expect(quotas.find((q) => q.key === 'classB')).toMatchObject({ percent: 90, tone: 'amber' });
    expect(quotas.find((q) => q.key === 'classA')).toMatchObject({ percent: 200, tone: 'danger' });
    expect(quotas.find((q) => q.key === 'workerCpu')).toMatchObject({ percent: 133, tone: 'danger' });
    expect(RATES.free.classB).toBe(10_000_000);
  });
});
