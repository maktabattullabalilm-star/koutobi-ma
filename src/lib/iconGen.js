/**
 * Browser-side PWA icon generation (backlog 31).
 *
 * The admin uploads one square PNG/JPEG. We render the required sizes locally
 * so a library never has to prepare five files, and upload each derivative to
 * R2 under a fresh key (immutable caching keeps old icons safe).
 */

const SIZES = [
  { field: 'favicon_url', size: 64, name: 'favicon' },
  { field: 'apple_touch_icon_url', size: 180, name: 'apple-touch' },
  { field: 'icon_192_url', size: 192, name: 'icon-192' },
  { field: 'icon_512_url', size: 512, name: 'icon-512' },
  { field: 'maskable_512_url', size: 512, name: 'maskable-512', maskable: true },
];

function toBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('تعذّر إنشاء الأيقونة'))), 'image/png');
  });
}

async function renderSquare(bitmap, size, { maskable = false, background = '#ffffff' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذّر إنشاء الأيقونة');

  if (maskable) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
  }
  // Maskable icons need a safe zone: keep the artwork inside the inner 80%.
  const pad = maskable ? Math.round(size * 0.1) : 0;
  const inner = size - pad * 2;
  const scale = Math.min(inner / bitmap.width, inner / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  ctx.drawImage(bitmap, pad + (inner - width) / 2, pad + (inner - height) / 2, width, height);
  return toBlob(canvas);
}

/**
 * @param {File} file
 * @param {{ background?: string }} options - maskable background (brand colour)
 * @returns {Promise<Array<{ field: string, blob: Blob, name: string, size: number }>>}
 */
export async function buildIconVariants(file, { background = '#ffffff' } = {}) {
  if (!file) throw new Error('اختر صورة أولاً');
  if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)) {
    throw new Error('الصيغة غير مدعومة — استخدم PNG أو JPG أو WebP');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const variants = [];
    for (const spec of SIZES) {
      const blob = await renderSquare(bitmap, spec.size, {
        maskable: spec.maskable,
        background,
      });
      variants.push({ field: spec.field, name: spec.name, size: spec.size, blob });
    }
    return variants;
  } finally {
    bitmap.close?.();
  }
}
