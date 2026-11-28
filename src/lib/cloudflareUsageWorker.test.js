import { describe, expect, it } from 'vitest';
import { buildQuery, normalize } from '../../worker/api/cloudflare-usage.js';

describe('Cloudflare analytics query', () => {
  const context = {
    account: 'acct',
    worker: 'shop',
    bucket: 'covers',
    from: '2026-10-29T00:00:00Z',
    to: '2026-11-28T00:00:00Z',
  };

  it('uses the verified dataset names and aggregate fields', () => {
    const query = buildQuery(context.account, context.worker, context.bucket, context.from, context.to);
    expect(query).toContain('workersInvocationsAdaptive');
    expect(query).toContain('cpuTimeUs'); // not cpuTime (rejected by the API)
    expect(query).toContain('r2OperationsAdaptiveGroups');
    expect(query).toContain('r2StorageAdaptiveGroups');
    expect(query).toContain('r2BandwidthUsageAdaptiveGroups');
    expect(query).toContain('orderBy: [datetime_DESC]');
    expect(query).toContain('datetime_DESC');
  });

  it('normalizes groups and splits R2 Class A/B operations', () => {
    const result = normalize(
      {
        viewer: {
          accounts: [
            {
              workers: [{ sum: { requests: 40, errors: 1, cpuTimeUs: 2_000_000, responseBodySize: 500 } }],
              operations: [
                { sum: { requests: 3 }, dimensions: { actionType: 'PutObject' } },
                { sum: { requests: 7 }, dimensions: { actionType: 'GetObject' } },
              ],
              storage: [{ max: { payloadSize: 100, metadataSize: 20, objectCount: 4 } }],
              bandwidth: [{ sum: { bytesDownload: 200, bytesUpload: 30 } }],
            },
          ],
        },
      },
      context
    );
    expect(result.worker).toMatchObject({ requests: 40, errors: 1, cpuTimeMs: 2000, bytes: 500 });
    expect(result.r2).toMatchObject({
      storageBytes: 120,
      objectCount: 4,
      classA: 3,
      classB: 7,
      bytesDownload: 200,
      bytesUpload: 30,
    });
    expect(result.configured).toBe(true);
  });
});
