import { PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { requireAdmin } from './_lib/auth.mjs';
import { r2Client } from './_lib/r2.mjs';
import { variantKey, validateImageUpload } from './_lib/media.mjs';

/**
 * POST /api/cover-variants
 * Body: { key: "covers/<original>", variants: [{ width, type: 'image/webp', base64 }] }
 * GET  /api/cover-variants?key=covers/<original>   → { done: boolean }
 * Header: Authorization: Bearer <supabase-access-token>
 *
 * Adds the responsive variants to a cover that already exists — no new original
 * is written, so the book keeps its current cover URL.
 */
export const config = {
  path: '/api/cover-variants',
};

const MAX_BYTES = 6 * 1024 * 1024;

export default async function handler(req) {
  try {
    if (req.method !== 'GET' && req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const auth = await requireAdmin(req);
    if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

    const r2 = r2Client();
    const publicUrl = process.env.R2_PUBLIC_URL;
    if (!r2 || !publicUrl) {
      return Response.json({ error: 'متغيرات R2 غير مضبوطة' }, { status: 500 });
    }
    const { s3, bucket } = r2;
    const base = publicUrl.replace(/\/+$/, '');

    const isProbe = req.method === 'GET';
    const body = isProbe ? {} : await req.json().catch(() => ({}));
    const key = isProbe ? new URL(req.url).searchParams.get('key') : body?.key;
    if (typeof key !== 'string' || !variantKey(key, 400)) {
      return Response.json({ error: 'مفتاح الصورة غير صالح' }, { status: 400 });
    }

    const exists = async (k) => {
      try {
        await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: k }));
        return true;
      } catch {
        return false;
      }
    };

    if (isProbe) return Response.json({ key, done: await exists(variantKey(key, 400)) });
    if (!(await exists(key))) return Response.json({ error: 'الصورة الأصلية غير موجودة' }, { status: 404 });

    const written = [];
    for (const variant of Array.isArray(body?.variants) ? body.variants : []) {
      try {
        const vKey = variantKey(key, variant?.width);
        if (!vKey || !variant?.base64) continue;
        const buffer = Buffer.from(variant.base64, 'base64');
        if (buffer.length === 0 || buffer.length > MAX_BYTES) continue;
        const checked = validateImageUpload(buffer, 'image/webp');
        if (!checked || checked.mime !== 'image/webp') continue;
        await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: vKey,
            Body: buffer,
            ContentType: 'image/webp',
            ContentDisposition: 'inline',
            CacheControl: 'public, max-age=31536000, immutable',
          })
        );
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
