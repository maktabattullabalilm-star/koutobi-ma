import { requireAdmin } from '../lib/auth.js';

/**
 * Admin-only Cloudflare usage readout.
 *
 * Reads the same GraphQL datasets as the Cloudflare dashboard, with a
 * read-only account token stored as the `CF_USAGE_TOKEN` Worker secret.
 * Results are cached at the edge for 15 min: GraphQL analytics is
 * cost-limited, and these numbers do not change second by second.
 */
const GRAPHQL_ENDPOINT = 'https://api.cloudflare.com/client/v4/graphql';
const WINDOW_DAYS = 30; // R2 analytics only exposes 31 days
const CACHE_TTL_SECONDS = 15 * 60;
const CACHE_PATH = '/__cloudflare_usage_cache';

// R2 bills writes/listing as Class A and reads as Class B (documented tiers).
const CLASS_A = new Set([
  'PutObject',
  'CopyObject',
  'DeleteObject',
  'ListObjects',
  'ListBuckets',
  'CreateMultipartUpload',
  'UploadPart',
  'UploadPartCopy',
  'CompleteMultipartUpload',
  'AbortMultipartUpload',
  'ListParts',
  'PutBucketEncryption',
  'PutBucketLifecycleConfiguration',
]);

function reply(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

const lit = (value) => JSON.stringify(String(value));
const iso = (date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z');
const num = (value) => Number(value || 0);

export function buildQuery(account, worker, bucket, from, to) {
  return `query CloudflareUsage {
    viewer {
      accounts(filter: { accountTag: ${lit(account)} }) {
        workers: workersInvocationsAdaptive(
          limit: 1
          filter: { datetime_geq: ${lit(from)}, datetime_leq: ${lit(to)}, scriptName: ${lit(worker)} }
        ) {
          sum { requests errors cpuTimeUs duration responseBodySize }
        }
        operations: r2OperationsAdaptiveGroups(
          limit: 100
          filter: { datetime_geq: ${lit(from)}, datetime_leq: ${lit(to)}, bucketName: ${lit(bucket)} }
        ) {
          sum { requests }
          dimensions { actionType }
        }
        storage: r2StorageAdaptiveGroups(
          limit: 1
          filter: { datetime_geq: ${lit(from)}, datetime_leq: ${lit(to)}, bucketName: ${lit(bucket)} }
          orderBy: [datetime_DESC]
        ) {
          max { payloadSize metadataSize objectCount }
          dimensions { datetime }
        }
        bandwidth: r2BandwidthUsageAdaptiveGroups(
          limit: 1
          filter: { datetime_geq: ${lit(from)}, datetime_leq: ${lit(to)}, bucketName: ${lit(bucket)} }
        ) {
          sum { bytesDownload bytesUpload }
        }
      }
    }
  }`;
}

export function normalize(data, { account, worker, bucket, from, to }) {
  const groups = data?.viewer?.accounts?.[0] || {};
  const workerSum = groups.workers?.[0]?.sum || {};
  const storageMax = groups.storage?.[0]?.max || {};
  const bandwidthSum = groups.bandwidth?.[0]?.sum || {};
  const byAction = {};
  let classA = 0;
  let classB = 0;
  for (const row of groups.operations || []) {
    const action = row.dimensions?.actionType || 'other';
    const requests = num(row.sum?.requests);
    byAction[action] = (byAction[action] || 0) + requests;
    if (CLASS_A.has(action)) classA += requests;
    else classB += requests;
  }
  return {
    configured: true,
    window: { days: WINDOW_DAYS, from, to },
    generatedAt: new Date().toISOString(),
    target: { account, worker, bucket },
    worker: {
      requests: num(workerSum.requests),
      errors: num(workerSum.errors),
      cpuTimeMs: Math.round(num(workerSum.cpuTimeUs) / 1000),
      durationMs: Math.round(num(workerSum.duration)),
      bytes: num(workerSum.responseBodySize),
    },
    r2: {
      storageBytes: num(storageMax.payloadSize) + num(storageMax.metadataSize),
      objectCount: num(storageMax.objectCount),
      classA,
      classB,
      operations: byAction,
      bytesDownload: num(bandwidthSum.bytesDownload),
      bytesUpload: num(bandwidthSum.bytesUpload),
    },
  };
}

async function loadUsage(env, context) {
  const token = String(env.CF_USAGE_TOKEN || '').trim();
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: buildQuery(context.account, context.worker, context.bucket, context.from, context.to),
    }),
  });
  if (!res.ok) throw new Error(`Cloudflare API responded with ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message || 'Cloudflare analytics query failed');
  return normalize(json.data, context);
}

export async function handleCloudflareUsage(request, env) {
  const auth = await requireAdmin(env, request);
  if (auth.error) return reply({ error: auth.error }, auth.status);

  const token = String(env.CF_USAGE_TOKEN || '').trim();
  if (!token) return reply({ configured: false, reason: 'missing-token' });

  const context = {
    account: String(env.CF_ACCOUNT_ID || ''),
    worker: String(env.WORKER_NAME || ''),
    bucket: String(env.R2_BUCKET || ''),
  };
  if (!context.account || !context.worker || !context.bucket) {
    return reply({ configured: false, reason: 'missing-target' });
  }
  const to = new Date();
  context.from = iso(new Date(to.getTime() - WINDOW_DAYS * 24 * 3600 * 1000));
  context.to = iso(to);

  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(
    `${'https://usage.local'}${CACHE_PATH}/${context.account}/${context.worker}/${context.bucket}`,
    { method: 'GET' }
  );
  if (cache) {
    const hit = await cache.match(key);
    if (hit) {
      try {
        return Response.json(await hit.json(), { headers: { 'cache-control': 'no-store' } });
      } catch {
        // corrupt entry — refetch below
      }
    }
  }
  try {
    const usage = await loadUsage(env, context);
    if (cache) {
      await cache.put(
        key,
        new Response(JSON.stringify(usage), {
          headers: { 'content-type': 'application/json', 'cache-control': `max-age=${CACHE_TTL_SECONDS}` },
        })
      );
    }
    return reply(usage);
  } catch (error) {
    return reply({ configured: true, error: error?.message || 'تعذّر قراءة بيانات Cloudflare' }, 502);
  }
}
