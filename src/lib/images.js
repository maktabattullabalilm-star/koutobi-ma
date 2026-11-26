/**
 * Client-side image helpers.
 * - fitDimensions / isDeletableR2Key are pure (unit-tested).
 * - resizeImageToLimit needs canvas (browser only, hand-tested per TESTING.md).
 */
import { R2_PREFIX } from './constants';

export const IMAGE_MAX_KB = 180;
export const IMAGE_MAX_DIM = 1600;
export const IMAGE_MAX_COUNT = 5;

/**
 * Responsive cover variants (1.3.5).
 * Uploads write `covers/<base>.<ext>` plus `covers/<base>-400.webp`,
 * `-800.webp`, `-1200.webp`. The storefront derives those URLs directly from
 * the stored original, so no image-CDN/transform service is required.
 */
export const COVER_WIDTHS = [400, 800, 1200];
export const DEFAULT_COVER_SIZES = '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw';

const VARIANT_URL_RE = /-\d+\.webp(\?.*)?$/;

/** `covers/<base>.jpg` → `covers/<base>-<width>.webp`. Pure; null when not ours. */
export function coverVariantUrl(src, width) {
  if (!src || !/^https?:\/\//i.test(src)) return null;
  if (!src.includes(`/${R2_PREFIX}`) || VARIANT_URL_RE.test(src)) return null;
  return String(src).replace(/\.(jpe?g|png|webp|gif|avif)(\?.*)?$/i, `-${width}.webp$2`);
}

/** srcset for our covers, or undefined (not a cover / already a variant). */
export function coverSrcSet(src, widths = COVER_WIDTHS) {
  if (!src || coverVariantUrl(src, widths[0]) === null) return undefined;
  return widths.map((w) => `${coverVariantUrl(src, w)} ${w}w`).join(', ');
}

/** Scale (w,h) to fit inside maxDim on the longest side. Never upscales. */
export function fitDimensions(width, height, maxDim = IMAGE_MAX_DIM) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (w <= 0 || h <= 0 || maxDim <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxDim / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/**
 * Only keys we created may be deleted: exactly `covers/<filename>`,
 * no subfolders, no `..`, safe filename characters.
 * Server enforces the same pattern via R2_KEY_RE in _lib/media.mjs.
 */
const R2_KEY_RE = new RegExp(`^${R2_PREFIX}[A-Za-z0-9._-]+$`);
export function isDeletableR2Key(key) {
  return typeof key === 'string' && R2_KEY_RE.test(key);
}

/**
 * Pull image Files out of a paste/drop item list (ClipboardEvent /
 * DragEvent DataTransferItemList). Pure and unit-tested — the components
 * just forward `e.clipboardData.items` / `e.dataTransfer.items`.
 * Accepts array-likes of { kind, type, getAsFile }.
 */
export function extractImageFiles(items) {
  const out = [];
  for (const item of Array.from(items || [])) {
    if (item?.kind === 'file' && String(item?.type || '').startsWith('image/')) {
      try {
        const f = item.getAsFile?.();
        if (f) out.push(f);
      } catch {
        /* unreadable item — skip */
      }
    }
  }
  return out;
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('ملف الصورة غير صالح'));
    };
    img.src = url;
  });
}

/**
 * Decode a File/Blob for canvas drawing.
 * - Preferred path: `createImageBitmap(blob)` decodes straight from memory —
 *   no object URL, so no CSP `img-src` decision. A stale/over-strict CSP must
 *   never be reported to the admin as "ملف الصورة غير صالح".
 * - Fallback: `<img>` + blob URL for browsers that lack or reject it.
 * Both expose width/height, and both are accepted by `ctx.drawImage`.
 */
async function decodeImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* unsupported format or browser — try the <img> path below */
    }
  }
  return loadImage(file);
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('تعذّر معالجة الصورة'))), type, quality);
  });
}

/**
 * Resize an image file in the browser so the result is ≤ maxKB.
 * - Max dimension 1600px on the longest side (no upscale).
 * - PNG/GIF/SVG → JPEG (canvas quality param doesn't apply to PNG,
 *   GIF keeps its first frame only); JPEG/WebP keep their type.
 * - JPEG-quality step-down 0.90 → 0.60; if still too big, one extra
 *   pass at 70% dimensions.
 * Returns { blob, contentType, ext }.
 */
export async function resizeImageToLimit(file, { maxDim = IMAGE_MAX_DIM, maxKB = IMAGE_MAX_KB } = {}) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('اختر ملف صورة صالحاً');
  }
  const srcType = file.type;
  const outType = srcType === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const ext = outType === 'image/webp' ? 'webp' : 'jpg';

  const img = await decodeImage(file);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) throw new Error('تعذّر قراءة أبعاد الصورة');

  const limit = maxKB * 1024;
  const canvas = document.createElement('canvas');

  const render = async (w, h) => {
    const d = fitDimensions(w, h, maxDim);
    canvas.width = d.width;
    canvas.height = d.height;
    const ctx = canvas.getContext('2d');
    // JPEG has no transparency — paint white behind transparent sources.
    if (outType === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, d.width, d.height);
    }
    ctx.drawImage(img, 0, 0, d.width, d.height);
    let quality = 0.9;
    let blob = await canvasToBlob(canvas, outType, quality);
    while (blob.size > limit && quality > 0.6) {
      quality = Math.round((quality - 0.05) * 100) / 100;
      blob = await canvasToBlob(canvas, outType, quality);
    }
    return blob;
  };

  try {
    let blob = await render(naturalW, naturalH);
    if (blob.size > limit) {
      // Last resort: shrink dimensions to 70% and retry once.
      blob = await render(Math.round(naturalW * 0.7), Math.round(naturalH * 0.7));
    }
    return { blob, contentType: outType, ext };
  } finally {
    // ImageBitmap holds decoded pixels outside the GC-managed DOM; release it.
    img.close?.();
  }
}

/** R2 keys of an original cover's variants — for deletion / orphan accounting. */
export function coverVariantKeys(r2Key, widths = COVER_WIDTHS) {
  if (!r2Key || typeof r2Key !== 'string') return [];
  const stem = r2Key.replace(/\.[^.]+$/, '');
  return widths.map((w) => `${stem}-${w}.webp`);
}

/** Blob/File → base64 payload (without the data: prefix). */
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('تعذّر قراءة الصورة'));
    reader.readAsDataURL(blob);
  });
}

/** Encode a decoded image at `width` (never upscaled) as WebP. */
async function renderWebp(img, naturalW, naturalH, width, quality = 0.82) {
  const target = Math.min(Number(width) || 0, naturalW);
  if (!target) return null;
  const d = fitDimensions(target, (target / naturalW) * naturalH, width);
  const canvas = document.createElement('canvas');
  canvas.width = d.width;
  canvas.height = d.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, d.width, d.height);
  const blob = await canvasToBlob(canvas, 'image/webp', quality);
  // Browsers without a WebP encoder silently return another type — skip then.
  return blob.type === 'image/webp' ? blob : null;
}

/**
 * Build the responsive variants from the same decoded bitmap as the original.
 * Returns the 400/800/1200 WebP blobs (skipping any the browser cannot encode
 * or that would upscale). Never throws for encoding problems: an empty list
 * means "upload just the original", exactly as before 1.3.5.
 */
export async function buildCoverVariants(file, widths = COVER_WIDTHS) {
  if (!file || !file.type?.startsWith('image/')) return [];
  const img = await decodeImage(file);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  try {
    if (!naturalW || !naturalH) return [];
    const out = [];
    for (const width of widths) {
      // A variant wider than the source would just upscale — skip it.
      if (width > naturalW) continue;
      const blob = await renderWebp(img, naturalW, naturalH, width);
      if (blob) out.push({ width, blob });
    }
    return out;
  } finally {
    img.close?.();
  }
}
