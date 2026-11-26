import { describe, expect, it } from 'vitest';
// The browser (srcset/deletion) and the upload handler (keys) must agree
// exactly, or the storefront would request objects that were never written.
import { coverSrcSet, coverVariantKeys, COVER_WIDTHS } from './images';
import { variantKey } from '../../worker/lib/media.js';

const ORIGIN = 'https://pub-example.r2.dev';
const ORIGINAL = `${ORIGIN}/covers/1690000000-my-cover-a1b2c3.jpg`;
const KEY = 'covers/1690000000-my-cover-a1b2c3.jpg';

describe('responsive covers: browser srcset === server keys (1.3.6)', () => {
  it('every srcset candidate is exactly what the upload handler writes', () => {
    const set = coverSrcSet(ORIGINAL);
    expect(set).toBeTruthy();
    for (const width of COVER_WIDTHS) {
      const serverKey = variantKey(KEY, width);
      expect(serverKey).toBe(`covers/1690000000-my-cover-a1b2c3-${width}.webp`);
      expect(set).toContain(`${ORIGIN}/${serverKey} ${width}w`);
    }
    // and the client's deletion list matches the same keys
    expect(coverVariantKeys(KEY)).toEqual(COVER_WIDTHS.map((w) => variantKey(KEY, w)));
  });
});
