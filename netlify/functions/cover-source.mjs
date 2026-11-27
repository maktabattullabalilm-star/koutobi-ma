import { GetObjectCommand } from '@aws-sdk/client-s3';
import { requireAdmin } from './_lib/auth.mjs';
import { r2Client } from './_lib/r2.mjs';
import { R2_KEY_RE, sniffImage } from './_lib/media.mjs';

/**
 * GET /api/cover-source?key=covers/<file>
 * Header: Authorization: Bearer <supabase-access-token>
 *
 * Serves an existing R2 object from OUR origin so the admin "upgrade covers"
 * backfill can draw it into a canvas without CORS tainting (the public r2.dev
 * bucket sends no Access-Control-Allow-Origin header).
 */
export const config = {
  path: '/api/cover-source',
};

export default async function handler(req) {
  try {
    if (req.method !== 'GET') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const auth = await requireAdmin(req);
    if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

    const key = new URL(req.url).searchParams.get('key') || '';
    if (!R2_KEY_RE.test(key)) {
      return Response.json({ error: 'مفتاح الصورة غير صالح' }, { status: 400 });
    }

    const r2 = r2Client();
    if (!r2) {
      return Response.json(
        {
          error:
            'متغيرات R2 غير مضبوطة — عيّن R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET',
        },
        { status: 500 }
      );
    }

    const { s3, bucket } = r2;
    const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!object.Body) return Response.json({ error: 'الصورة غير موجودة' }, { status: 404 });

    // Never hand the browser a non-image type: sniff the bytes when the object
    // has no ContentType, otherwise the canvas path fails with a misleading
    // "WebP unsupported" error.
    const bytes = new Uint8Array(await object.Body.transformToByteArray());
    const claimed = object.ContentType || '';
    const sniffed = sniffImage(bytes);
    const type = claimed.startsWith('image/') ? claimed : sniffed?.mime;
    if (!type) return Response.json({ error: 'الملف ليس صورة صالحة' }, { status: 415 });

    return new Response(bytes, {
      headers: { 'content-type': type, 'cache-control': 'private, max-age=300' },
    });
  } catch (err) {
    if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
      return Response.json({ error: 'الصورة غير موجودة' }, { status: 404 });
    }
    console.error('cover-source error:', err);
    return Response.json({ error: 'تعذّر قراءة الصورة — حاول مجددًا' }, { status: 500 });
  }
}
