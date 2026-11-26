import { requireAdmin } from '../lib/auth.js';
import { bucket, publicUrl, putObject } from '../lib/r2.js';
import { validateImageUpload, buildR2Key, base64ToBytes, variantKey } from '../lib/media.js';

/**
 * POST /api/upload-image   (routed by worker/index.js)
 * Body: { file: { name, type, base64 } }
 * Header: Authorization: Bearer <supabase-access-token>
 *
 * 1. Verifies the caller is a Supabase user with role = 'admin'
 * 2. Uploads the image to Cloudflare R2 via the native bucket binding
 * 3. Returns the public URL for storage in the `books.cover_image` column
 */
const MAX_BYTES = 6 * 1024 * 1024;

export async function handleUploadImage(request, env) {
  try {
    if (request.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    // ---------- 1. Auth: must be an admin (shared anon+RLS gate) ----------
    const auth = await requireAdmin(env, request);
    if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

    // ---------- 2. R2 configuration (bucket binding + public base URL) ----------
    const bkt = bucket(env);
    const base = publicUrl(env);
    if (!bkt || !base) {
      return Response.json(
        { error: 'R2 غير مضبوط — تحقق من ربط الحاوية (r2_buckets) ومن R2_PUBLIC_URL' },
        { status: 500 }
      );
    }

    // ---------- 3. Read & validate payload ----------
    const body = await request.json();
    const file = body?.file;
    if (!file?.base64 || !file?.type || !file?.name) {
      return Response.json({ error: 'الملف مطلوب (base64 + type + name)' }, { status: 400 });
    }

    const cleanName = (file.name || 'cover').replace(/[^\w.-]/g, '_').replace(/\.[^.]+$/, '') || 'cover';

    const imageBytes = base64ToBytes(file.base64);
    if (imageBytes.length === 0) {
      return Response.json({ error: 'ملف فارغ' }, { status: 400 });
    }
    if (imageBytes.length > MAX_BYTES) {
      return Response.json({ error: 'حجم الصورة يتجاوز 6MB' }, { status: 413 });
    }

    // Server-truth validation: magic bytes must match claimed MIME.
    // SVG + any non-raster format rejected (stored-XSS + polyglot risk).
    // Client contract: browser pre-resizes to ≤180KB jpeg/webp (see src/lib/images.js);
    // server cap here is a hard backstop, not the target size.
    const checked = validateImageUpload(imageBytes, file.type);
    if (!checked) {
      return Response.json(
        { error: 'صيغة الصورة غير مدعومة أو غير صالحة (PNG/JPEG/WebP/GIF/AVIF فقط)' },
        { status: 400 }
      );
    }

    // ---------- 4. Upload to R2 ----------
    const key = buildR2Key(cleanName, checked.ext);

    await putObject(bkt, key, imageBytes, {
      contentType: checked.mime,
      contentDisposition: 'inline',
      cacheControl: 'public, max-age=31536000, immutable',
    });

    // ---------- 5. Responsive variants (optional, 1.3.5) ----------
    // Always derived from the uploaded key — never from client-supplied paths.
    // A variant failure must never cost us the original cover.
    const variants = [];
    for (const variant of Array.isArray(body?.variants) ? body.variants : []) {
      try {
        const vKey = variantKey(key, variant?.width);
        if (!vKey || !variant?.base64) continue;
        const vBytes = base64ToBytes(variant.base64);
        if (vBytes.length === 0 || vBytes.length > MAX_BYTES) continue;
        // Server truth: bytes must actually be WebP, whatever the client claims.
        const vChecked = validateImageUpload(vBytes, 'image/webp');
        if (!vChecked || vChecked.mime !== 'image/webp') continue;
        await putObject(bkt, vKey, vBytes, {
          contentType: 'image/webp',
          contentDisposition: 'inline',
          cacheControl: 'public, max-age=31536000, immutable',
        });
        variants.push({ width: Number(variant.width), key: vKey, url: `${base}/${vKey}` });
      } catch (err) {
        console.error('upload-image variant error:', err);
      }
    }

    const url = `${base}/${key}`;
    return Response.json({ url, key, variants });
  } catch (err) {
    console.error('upload-image error:', err);
    return Response.json({ error: 'حدث خطأ أثناء الرفع — حاول مجددًا' }, { status: 500 });
  }
}
