import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCoverVariants } from './images';

/**
 * Regression guard for the 1.3.6 backfill report "تعذّر إنشاء النسخ المصغّرة
 * (WebP غير مدعوم)". These are the REAL measured dimensions of the covers that
 * failed: all of them are narrower than 400px, so the honest result is
 * `skipped: 'too-small'` — not a WebP error.
 */
const REAL_COVERS = [
  ['أمهات المؤمنين زوجات النبي', 238, 424],
  ['شرح المقدمة الجزرية - سويد', 357, 500],
  ['المنح الفكرية', 232, 217],
  ['جامع شروح المقدمة الجزرية', 387, 516],
  ['الحواشي الأزهرية', 381, 524],
  ['الشرح المنهجي', 350, 500],
  ['منظومة المقدمة الجزرية', 354, 500],
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubCanvas(encodeAs = 'image/webp') {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }));
  HTMLCanvasElement.prototype.toBlob = function (cb) {
    cb(new Blob([new Uint8Array(99)], { type: encodeAs }));
  };
}

const jpegFile = () => new File([new Uint8Array(4)], 'cover.jpg', { type: 'image/jpeg' });

describe('backfill on real (narrow) covers reports too-small, not a WebP failure', () => {
  for (const [title, width, height] of REAL_COVERS) {
    it(`${title} — ${width}×${height}`, async () => {
      stubCanvas();
      vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width, height, close: vi.fn() }));

      const built = await buildCoverVariants(jpegFile());

      expect(built.variants).toEqual([]);
      expect(built.skipped).toBe('too-small');
      expect(built).toMatchObject({ sourceWidth: width, sourceHeight: height });
    });
  }

  it('a wide cover still yields the widths it can (798×1000 → 400)', async () => {
    stubCanvas();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 798, height: 1000, close: vi.fn() })
    );
    const built = await buildCoverVariants(jpegFile());
    expect(built.variants.map((v) => v.width)).toEqual([400]);
    expect(built.skipped).toBeNull();
  });
});
