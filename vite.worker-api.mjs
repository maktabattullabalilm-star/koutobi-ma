import { loadEnv } from 'vite';
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { handleUploadImage } from './worker/api/upload-image.js';
import { handleDeleteImage } from './worker/api/delete-image.js';
import { handleCoverSource } from './worker/api/cover-source.js';
import { handleCoverVariants } from './worker/api/cover-variants.js';
import { handleCloudflareUsage } from './worker/api/cloudflare-usage.js';
import { handleSupabaseUsage } from './worker/api/supabase-usage.js';
import { handleCatalog } from './worker/api/catalog.js';

/**
 * Dev-only: serve the Cloudflare Worker's `/api/*` handlers under `npm run dev`.
 *
 * Plain `vite dev` has no /api/* handler, so every backend call 404s. This
 * middleware imports the very same handler functions `worker/index.js` routes
 * to in production, builds a WHATWG Request from the Node request and streams
 * the Response back. Cloudflare's R2 binding is replaced by a small S3 adapter
 * so local hand-testing still writes to the real bucket.
 *
 * - apply: 'serve' → never bundled, zero production impact.
 * - .env / .env.local are merged into process.env (real env wins), because the
 *   server-only keys (SUPABASE_URL, R2_*) are not VITE_* prefixed.
 */
const ROUTES = {
  '/api/upload-image': handleUploadImage,
  '/api/delete-image': handleDeleteImage,
  '/api/cover-source': handleCoverSource,
  '/api/cover-variants': handleCoverVariants,
  '/api/cloudflare-usage': handleCloudflareUsage,
  '/api/supabase-usage': handleSupabaseUsage,
};

/** R2 `head`/`get` return null for missing keys; S3 throws. Normalise that. */
function isMissing(err) {
  return err?.name === 'NoSuchKey' || err?.name === 'NotFound' || err?.$metadata?.httpStatusCode === 404;
}

/**
 * Minimal R2-binding stand-in backed by R2's S3-compatible API. Only the
 * methods used by worker/api/* are implemented: get / head / put / delete.
 */
function localBucket(env) {
  const account = env.R2_ACCOUNT_ID;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  const name = env.R2_BUCKET;
  if (!account || !accessKeyId || !secretAccessKey || !name) return null;

  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${account}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  return {
    async get(key) {
      let object;
      try {
        object = await s3.send(new GetObjectCommand({ Bucket: name, Key: key }));
      } catch (err) {
        if (isMissing(err)) return null;
        throw err;
      }
      return {
        httpMetadata: { contentType: object.ContentType || '' },
        async arrayBuffer() {
          const bytes = await object.Body.transformToByteArray();
          return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        },
      };
    },

    async head(key) {
      try {
        return await s3.send(new HeadObjectCommand({ Bucket: name, Key: key }));
      } catch (err) {
        if (isMissing(err)) return null;
        throw err;
      }
    },

    async put(key, body, options = {}) {
      const metadata = options.httpMetadata || {};
      await s3.send(
        new PutObjectCommand({
          Bucket: name,
          Key: key,
          Body: body,
          ContentType: metadata.contentType,
          ContentDisposition: metadata.contentDisposition,
          CacheControl: metadata.cacheControl,
        })
      );
    },

    async delete(key) {
      await s3.send(new DeleteObjectCommand({ Bucket: name, Key: key }));
    },
  };
}

export function localWorkerApi() {
  return {
    name: 'local-worker-api',
    apply: 'serve',
    async configureServer(server) {
      const root = server.config.root;
      const fileEnv = loadEnv(server.config.mode, root, '');
      for (const [k, v] of Object.entries(fileEnv)) {
        if (process.env[k] === undefined && v !== undefined) process.env[k] = v;
      }

      // The Worker receives a single `env` object with bindings + vars. In dev,
      // vars come from the shell/.env and the R2 binding is the S3 adapter.
      const env = { ...process.env, BUCKET: localBucket(process.env) };
      console.warn(`[worker-api] serving ${Object.keys(ROUTES).length} /api routes from worker/api`);

      server.middlewares.use(async (req, res, next) => {
        let pathname = '';
        try {
          pathname = new URL(req.url || '/', 'http://localhost').pathname;
        } catch {
          return next();
        }
        const handler = ROUTES[pathname];
        // Public catalogue reads, mirroring worker/index.js. There is no Cache API in dev,
        // so these simply pass through to Supabase — same shape, no caching.
        const catalog = pathname.match(/^\/api\/catalog\/([a-z]+)$/);
        if (!handler && !catalog) return next();
        try {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const body = Buffer.concat(chunks);
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers || {})) {
            if (value === undefined || key.toLowerCase() === 'content-length') continue;
            if (Array.isArray(value)) value.forEach((item) => headers.append(key, item));
            else headers.set(key, value);
          }
          const request = new Request(`http://localhost${req.url}`, {
            method: req.method,
            headers,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          });
          const response = catalog
            ? await handleCatalog(request, env, catalog[1])
            : await handler(request, env);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => {
            if (key.toLowerCase() === 'content-length') return;
            res.setHeader(key, value);
          });
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          console.error('[worker-api] handler error:', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'خطأ في خادم التطوير المحلي' }));
        }
      });
    },
  };
}
