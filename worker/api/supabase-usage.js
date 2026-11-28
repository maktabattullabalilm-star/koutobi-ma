import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '../lib/auth.js';

/**
 * Admin-only Supabase usage readout for the combined Usage page.
 * Management API calls use a scoped read-only PAT (Worker secret); the
 * database/Storage/auth snapshot comes from an admin-checked RPC using the
 * caller's own JWT. Cached 15 min (usage.api-counts is rate-limited).
 */
const MANAGEMENT_API = 'https://api.supabase.com';
const CACHE_TTL_SECONDS = 15 * 60;
const CACHE_PATH = '/__supabase_usage_cache';

function reply(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

async function managementFetch(env, path) {
  const token = String(env.SUPABASE_MANAGEMENT_TOKEN || '').trim();
  const res = await fetch(`${MANAGEMENT_API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`Supabase Management API responded with ${res.status}`);
  const json = await res.json();
  if (json?.error)
    throw new Error(typeof json.error === 'string' ? json.error : 'Supabase analytics query failed');
  return json;
}

export function summarizeCounts(rows) {
  const totals = {
    rest: 0,
    auth: 0,
    realtime: 0,
    storage: 0,
  };
  for (const row of rows || []) {
    totals.rest += Number(row.total_rest_requests || 0);
    totals.auth += Number(row.total_auth_requests || 0);
    totals.realtime += Number(row.total_realtime_requests || 0);
    totals.storage += Number(row.total_storage_requests || 0);
  }
  const from = rows?.[0]?.timestamp;
  const to = rows?.[rows.length - 1]?.timestamp;
  return { totals, days: rows?.length || 0, from, to };
}

async function readSnapshot(env, request) {
  const jwt = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const client = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const { data, error } = await client.rpc('admin_usage_snapshot');
  if (error) throw new Error(error.message || 'تعذّر قراءة لقطة قاعدة البيانات');
  return data || {};
}

export async function handleSupabaseUsage(request, env) {
  const auth = await requireAdmin(env, request);
  if (auth.error) return reply({ error: auth.error }, auth.status);

  if (!String(env.SUPABASE_MANAGEMENT_TOKEN || '').trim()) {
    return reply({ configured: false, reason: 'missing-token' });
  }
  const ref = String(env.SUPABASE_PROJECT_REF || '');
  if (!ref) return reply({ configured: false, reason: 'missing-target' });

  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(`${'https://usage.local'}${CACHE_PATH}/${ref}`, { method: 'GET' });
  if (cache) {
    const hit = await cache.match(key);
    if (hit) {
      try {
        return Response.json(await hit.json(), { headers: { 'cache-control': 'no-store' } });
      } catch {
        // corrupt entry — refetch
      }
    }
  }

  try {
    const [countsResponse, diskResponse] = await Promise.all([
      managementFetch(
        env,
        `/v1/projects/${encodeURIComponent(ref)}/analytics/endpoints/usage.api-counts?interval=1day`
      ),
      managementFetch(env, `/v1/projects/${encodeURIComponent(ref)}/config/disk/util`),
    ]);
    const counts = summarizeCounts(countsResponse.result);
    const metrics = diskResponse.metrics || {};
    const snapshot = await readSnapshot(env, request);
    const result = {
      configured: true,
      generatedAt: new Date().toISOString(),
      projectRef: ref,
      window: { days: counts.days, from: counts.from, to: counts.to },
      requests: counts.totals,
      disk: {
        sizeBytes: Number(metrics.fs_size_bytes || 0),
        usedBytes: Number(metrics.fs_used_bytes || 0),
        availableBytes: Number(metrics.fs_avail_bytes || 0),
        sampledAt: diskResponse.timestamp || null,
      },
      snapshot: {
        databaseBytes: Number(snapshot.database_bytes || 0),
        storageBytes: Number(snapshot.storage_bytes || 0),
        authUsers: Number(snapshot.auth_users || 0),
        books: Number(snapshot.books || 0),
        orders: Number(snapshot.orders || 0),
        profiles: Number(snapshot.profiles || 0),
      },
    };
    if (cache) {
      await cache.put(
        key,
        new Response(JSON.stringify(result), {
          headers: { 'content-type': 'application/json', 'cache-control': `max-age=${CACHE_TTL_SECONDS}` },
        })
      );
    }
    return reply(result);
  } catch (error) {
    return reply({ configured: true, error: error?.message || 'تعذّر قراءة بيانات Supabase' }, 502);
  }
}
