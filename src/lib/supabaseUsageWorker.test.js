import { describe, expect, it } from 'vitest';
import { summarizeCounts } from '../../worker/api/supabase-usage.js';

describe('Supabase Management API normalization', () => {
  it('sums daily service requests and keeps the window', () => {
    const rows = [
      {
        timestamp: '2026-11-27T00:00:00Z',
        total_rest_requests: 10,
        total_auth_requests: 2,
        total_realtime_requests: 0,
        total_storage_requests: 1,
      },
      {
        timestamp: '2026-11-28T00:00:00Z',
        total_rest_requests: 5,
        total_auth_requests: 3,
        total_realtime_requests: 1,
        total_storage_requests: 0,
      },
    ];
    const result = summarizeCounts(rows);
    expect(result.totals).toEqual({ rest: 15, auth: 5, realtime: 1, storage: 1 });
    expect(result).toMatchObject({ days: 2, from: rows[0].timestamp, to: rows[1].timestamp });
  });

  it('handles an empty analytics response', () => {
    expect(summarizeCounts([])).toMatchObject({
      days: 0,
      totals: { rest: 0, auth: 0, realtime: 0, storage: 0 },
    });
  });
});
