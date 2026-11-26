import { requireAdmin } from '../lib/auth.js';
import { bucket, publicUrl, putObject } from '../lib/r2.js';
import { variantKey, base64ToBytes, validateImageUpload } from '../lib/media.js';

/**
 * POST /api/cover-variants   (routed by worker/index.js)
 * Body: { key: "covers/<original>", variants: [{ width, type: 'image/webp', base64 }] }
 * Header: Authorization: Bearer <supabase-access-token>
 *
 * Adds the responsive variants to a cover that ALREADY exists, without writing
 * a new original — what the admin «ترقية الأغلفة» backfill needs. The book keeps
 * pointing at its existing cover URL; only the derived `-400/-800/-1200.webp`
 * objects are created. Keys are always derived server-side from `key`.
 */
const MAX_BYTES = 6 * 1024 * 1024;

export async function handleCoverVariants(request, env) {
  try {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const auth = await requireAdmin(env, request);
    if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

    const bkt = bucket(env);
    const base = publicUrl(env);
    if (!bkt || !base) {
      return Response.json({ error: 'R2 غير مضبوط — تحقق من ربط الحاوية (r2_buckets)' }, { status: 500 });
    }

    const url = new URL(request.url);
    const isProbe = request.method === 'GET';
    // Read the body exactly once — a second `request.json()` would fail.
    const body = isProbe ? {} : await request.json().catch(() => ({}));
    const key = isProbe ? url.searchParams.get('key') : body?.key;
    if (typeof key !== 'string' || !variantKey(key, 400)) {
      return Response.json({ error: 'مفتاح الصورة غير صالح' }, { status: 400 });
    }

    // A GET asks "are the variants already there?" — the admin page uses it to
    // skip covers on a re-run, making the backfill genuinely idempotent.
    if (isProbe) {
      const done = Boolean(await bkt.head(variantKey(key, 400)));
      return Response.json({ key, done });
    }

    // Only write variants for an object that really exists.
    if (!(await bkt.head(key))) {
      return Response.json({ error: 'الصورة الأصلية غير موجودة' }, { status: 404 });
    }

    const written = [];
    for (const variant of Array.isArray(body?.variants) ? body.variants : []) {
      try {
        const vKey = variantKey(key, variant?.width);
        if (!vKey || !variant?.base64) continue;
        const bytes = base64ToBytes(variant.base64);
        if (bytes.length === 0 || bytes.length > MAX_BYTES) continue;
        const checked = validateImageUpload(bytes, 'image/webp');
        if (!checked || checked.mime !== 'image/webp') continue;
        await putObject(bkt, vKey, bytes, {
          contentType: 'image/webp',
          contentDisposition: 'inline',
          cacheControl: 'public, max-age=31536000, immutable',
        });
        written.push({ width: Number(variant.width), key: vKey, url: `${base}/${vKey}` });
      } catch (err) {
        console.error('cover-variants write error:', err);
      }
    }

    if (!written.length) {
      return Response.json({ error: 'لم تُكتب أي نسخة — تحقق من صيغة الصور' }, { status: 400 });
    }
    return Response.json({ key, variants: written });
  } catch (err) {
    console.error('cover-variants error:', err);
    return Response.json({ error: 'حدث خطأ أثناء إنشاء النسخ — حاول مجددًا' }, { status: 500 });
  }
}
