import { requireAdmin } from '../lib/auth.js';
import { bucket } from '../lib/r2.js';
import { R2_KEY_RE } from '../lib/media.js';

/**
 * GET /api/cover-source?key=covers/<file>   (routed by worker/index.js)
 * Header: Authorization: Bearer <supabase-access-token>
 *
 * Serves an existing R2 object from OUR origin. The administrative
 * "upgrade covers" backfill draws the image into a canvas to re-encode the
 * 400/800/1200 variants, and a canvas read of the public r2.dev URL is blocked:
 * that bucket sends no CORS headers. Same-origin bytes keep the canvas clean.
 */
export async function handleCoverSource(request, env) {
  try {
    if (request.method !== 'GET') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const auth = await requireAdmin(env, request);
    if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

    const key = new URL(request.url).searchParams.get('key') || '';
    if (!R2_KEY_RE.test(key)) {
      return Response.json({ error: 'مفتاح الصورة غير صالح' }, { status: 400 });
    }

    const bkt = bucket(env);
    if (!bkt) {
      return Response.json({ error: 'R2 غير مضبوط — تحقق من ربط الحاوية (r2_buckets)' }, { status: 500 });
    }

    const object = await bkt.get(key);
    if (!object) return Response.json({ error: 'الصورة غير موجودة' }, { status: 404 });

    return new Response(object.body, {
      headers: {
        'content-type': object.httpMetadata?.contentType || 'application/octet-stream',
        'cache-control': 'private, max-age=300',
      },
    });
  } catch (err) {
    console.error('cover-source error:', err);
    return Response.json({ error: 'تعذّر قراءة الصورة — حاول مجددًا' }, { status: 500 });
  }
}
