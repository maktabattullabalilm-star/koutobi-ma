import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  coverSrcSet,
  coverVariantUrl,
  coverVariantKeys,
  buildCoverVariants,
  extractImageFiles,
  fitDimensions,
  isDeletableR2Key,
  resizeImageToLimit,
  IMAGE_MAX_COUNT,
  IMAGE_MAX_KB,
} from './images';

describe('fitDimensions', () => {
  it('never upscales small images', () => {
    expect(fitDimensions(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('scales the longest side down to maxDim', () => {
    expect(fitDimensions(3200, 2400)).toEqual({ width: 1600, height: 1200 });
    expect(fitDimensions(1000, 3000)).toEqual({ width: 533, height: 1600 });
  });

  it('respects a custom maxDim', () => {
    expect(fitDimensions(1000, 500, 200)).toEqual({ width: 200, height: 100 });
  });

  it('returns zeros for invalid input', () => {
    expect(fitDimensions(0, 100)).toEqual({ width: 0, height: 0 });
    expect(fitDimensions(-5, 100)).toEqual({ width: 0, height: 0 });
    expect(fitDimensions(NaN, 100)).toEqual({ width: 0, height: 0 });
  });
});

describe('isDeletableR2Key', () => {
  it('accepts keys we create under covers/', () => {
    expect(isDeletableR2Key('covers/1690000000-cover.jpg')).toBe(true);
    expect(isDeletableR2Key('covers/hisn.webp')).toBe(true);
    expect(isDeletableR2Key('covers/imported-abc_123.PNG')).toBe(true);
  });

  it('rejects traversal, subfolders and other prefixes', () => {
    expect(isDeletableR2Key('covers/../secret.jpg')).toBe(false);
    expect(isDeletableR2Key('covers/sub/x.jpg')).toBe(false);
    expect(isDeletableR2Key('other/x.jpg')).toBe(false);
    expect(isDeletableR2Key('https://x.r2.dev/covers/x.jpg')).toBe(false);
    expect(isDeletableR2Key('')).toBe(false);
    expect(isDeletableR2Key(null)).toBe(false);
    expect(isDeletableR2Key(undefined)).toBe(false);
  });

  it('keeps the gallery limits as specced', () => {
    expect(IMAGE_MAX_COUNT).toBe(5);
    expect(IMAGE_MAX_KB).toBe(180);
  });
});

describe('extractImageFiles', () => {
  const file = (type) => ({ kind: 'file', type, getAsFile: () => ({ name: 'x', type }) });
  it('keeps image files, drops everything else', () => {
    const items = [
      file('image/jpeg'),
      file('image/png'),
      file('text/plain'),
      { kind: 'string', type: 'text/plain' },
      { kind: 'file', type: 'image/webp', getAsFile: () => null },
      null,
    ];
    const out = extractImageFiles(items);
    expect(out).toHaveLength(2);
    expect(out[0].type).toBe('image/jpeg');
  });

  it('returns [] for empty/missing lists', () => {
    expect(extractImageFiles([])).toEqual([]);
    expect(extractImageFiles(null)).toEqual([]);
    expect(extractImageFiles(undefined)).toEqual([]);
  });
});

describe('resizeImageToLimit', () => {
  const jpegBlob = () => new Blob([new Uint8Array(2 * 1024)], { type: 'image/jpeg' });
  const file = (type = 'image/jpeg') => new File([new Uint8Array(16)], `x.${type.split('/')[1]}`, { type });

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    });
    HTMLCanvasElement.prototype.toBlob = function (cb) {
      cb(jpegBlob());
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('decodes via createImageBitmap, so no object URL / CSP img-src is involved', async () => {
    const drawImage = vi.fn();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ fillStyle: '', fillRect: vi.fn(), drawImage }));
    const bitmap = { width: 800, height: 600, close: vi.fn() };
    const decode = vi.fn().mockResolvedValue(bitmap);
    vi.stubGlobal('createImageBitmap', decode);

    const out = await resizeImageToLimit(file());

    expect(decode).toHaveBeenCalledOnce();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 800, 600);
    expect(bitmap.close).toHaveBeenCalledOnce();
    expect(out).toMatchObject({ contentType: 'image/jpeg', ext: 'jpg' });
    expect(out.blob.size).toBeLessThanOrEqual(IMAGE_MAX_KB * 1024);
  });

  it('falls back to <img> when createImageBitmap is unavailable', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    class FakeImage {
      naturalWidth = 1000;
      naturalHeight = 500;
      set src(value) {
        this._src = value;
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', FakeImage);

    const out = await resizeImageToLimit(file());

    expect(URL.createObjectURL).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
    expect(out.ext).toBe('jpg');
  });

  it('still reports a genuinely undecodable file', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('bad')));
    class BrokenImage {
      set src(value) {
        this._src = value;
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal('Image', BrokenImage);

    await expect(resizeImageToLimit(file())).rejects.toThrow('ملف الصورة غير صالح');
  });

  it('rejects non-image files before touching the decoder', async () => {
    const decode = vi.fn();
    vi.stubGlobal('createImageBitmap', decode);

    await expect(resizeImageToLimit(file('application/pdf'))).rejects.toThrow('اختر ملف صورة صالحاً');
    expect(decode).not.toHaveBeenCalled();
  });
});

describe('coverSrcSet (backlog 18 / 1.3.6)', () => {
  const COVER = 'https://pub-xxx.r2.dev/covers/1690000000-cover-a1b2c3.jpg';

  it('derives the 400/800/1200 WebP candidates from the stored original', () => {
    expect(coverSrcSet(COVER)).toBe(
      'https://pub-xxx.r2.dev/covers/1690000000-cover-a1b2c3-400.webp 400w, ' +
        'https://pub-xxx.r2.dev/covers/1690000000-cover-a1b2c3-800.webp 800w, ' +
        'https://pub-xxx.r2.dev/covers/1690000000-cover-a1b2c3-1200.webp 1200w'
    );
  });

  it('normalizes every supported source extension', () => {
    expect(coverVariantUrl('https://x.r2.dev/covers/a.webp', 400)).toBe('https://x.r2.dev/covers/a-400.webp');
    expect(coverVariantUrl('https://x.r2.dev/covers/a.png', 800)).toBe('https://x.r2.dev/covers/a-800.webp');
    expect(coverVariantUrl('https://x.r2.dev/covers/a.gif', 1200)).toBe(
      'https://x.r2.dev/covers/a-1200.webp'
    );
  });

  it('returns undefined for a URL that is already a variant', () => {
    expect(coverSrcSet('https://x.r2.dev/covers/a-400.webp')).toBeUndefined();
  });

  it('returns undefined for non-cover URLs and empty input', () => {
    expect(coverSrcSet('https://example.com/pic.jpg')).toBeUndefined();
    expect(coverSrcSet('/covers/local.jpg')).toBeUndefined();
    expect(coverSrcSet('')).toBeUndefined();
    expect(coverSrcSet(undefined)).toBeUndefined();
  });

  it('coverVariantKeys lists the three deletion keys', () => {
    expect(coverVariantKeys('covers/a-b.jpg')).toEqual([
      'covers/a-b-400.webp',
      'covers/a-b-800.webp',
      'covers/a-b-1200.webp',
    ]);
    expect(coverVariantKeys('')).toEqual([]);
  });
});

describe('buildCoverVariants (1.3.6)', () => {
  const webpBlob = (type = 'image/webp') => new Blob([new Uint8Array(1024)], { type });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders each width that does not upscale the source', async () => {
    const drawImage = vi.fn();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ fillStyle: '', fillRect: vi.fn(), drawImage }));
    HTMLCanvasElement.prototype.toBlob = function (cb) {
      cb(webpBlob());
    };
    const bitmap = { width: 1000, height: 1500, close: vi.fn() };
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));

    const built = await buildCoverVariants(new File([new Uint8Array(8)], 'c.jpg', { type: 'image/jpeg' }));

    // 1200 > 1000 natural width → skipped; 400 and 800 kept.
    expect(built.variants.map((v) => v.width)).toEqual([400, 800]);
    expect(built.variants.every((v) => v.blob.type === 'image/webp')).toBe(true);
    expect(built.skipped).toBeNull();
    expect(built).toMatchObject({ sourceWidth: 1000, sourceHeight: 1500 });
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('reports "too-small" (not a failure) when the source is under 400px', async () => {
    const encode = vi.fn();
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      fillStyle: '',
      fillRect: vi.fn(),
      drawImage: encode,
    }));
    HTMLCanvasElement.prototype.toBlob = function (cb) {
      cb(webpBlob());
    };
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 238, height: 424, close: vi.fn() })
    );

    const built = await buildCoverVariants(new File([new Uint8Array(8)], 'c.jpg', { type: 'image/jpeg' }));

    expect(built.variants).toEqual([]);
    expect(built.skipped).toBe('too-small');
    expect(built).toMatchObject({ sourceWidth: 238, sourceHeight: 424 });
    expect(encode).not.toHaveBeenCalled();
  });

  it('reports when the browser cannot encode WebP', async () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      fillStyle: '',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    }));
    HTMLCanvasElement.prototype.toBlob = function (cb) {
      cb(new Blob([new Uint8Array(64)], { type: 'image/png' }));
    };
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 1600, height: 2400, close: vi.fn() })
    );

    const built = await buildCoverVariants(new File([new Uint8Array(8)], 'c.jpg', { type: 'image/jpeg' }));
    expect(built.variants).toEqual([]);
    expect(built.skipped).toBe('no-webp-encode');
  });

  it('ignores non-image input', async () => {
    const built = await buildCoverVariants(
      new File([new Uint8Array(8)], 'x.pdf', { type: 'application/pdf' })
    );
    expect(built.variants).toEqual([]);
    expect(built.skipped).toBe('not-image');
  });

  it('reports no-canvas instead of crashing when the 2d context is unavailable', async () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 1200, height: 1800, close: vi.fn() })
    );
    const built = await buildCoverVariants(new File([new Uint8Array(8)], 'c.jpg', { type: 'image/jpeg' }));
    expect(built.skipped).toBe('no-canvas');
  });
});
