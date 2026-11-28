import { describe, expect, it } from 'vitest';
import { editionLabel, formatDate, formatPrice, isImagePath, isSoldOut, normalizeBook } from './format';

describe('editionLabel', () => {
  it('uses the Arabic dual form for two', () => {
    expect(editionLabel(2)).toBe('طبعتان');
  });

  it('counts 3-10 as a plural', () => {
    expect(editionLabel(3)).toBe('3 طبعات');
    expect(editionLabel(7)).toBe('7 طبعات');
  });

  it('returns to the singular above ten', () => {
    expect(editionLabel(11)).toBe('11 طبعة');
  });

  it('treats zero and one as a single edition', () => {
    expect(editionLabel(0)).toBe('طبعة واحدة');
    expect(editionLabel(1)).toBe('طبعة واحدة');
  });
});

describe('formatPrice', () => {
  it('formats a number with the درهم suffix', () => {
    const out = formatPrice(70);
    expect(out).toContain('درهم');
    expect(out).toContain('70');
  });

  it('keeps up to two decimals', () => {
    expect(formatPrice(70.5)).toContain('درهم');
  });

  it('accepts numeric strings', () => {
    expect(formatPrice('120')).toContain('120');
  });

  it('returns an em dash for null, undefined and NaN', () => {
    expect(formatPrice(null)).toBe('—');
    expect(formatPrice(undefined)).toBe('—');
    expect(formatPrice(NaN)).toBe('—');
    expect(formatPrice('abc')).toBe('—');
  });

  it('formats zero without crashing', () => {
    expect(formatPrice(0)).toContain('درهم');
  });
});

describe('formatDate', () => {
  it('formats a valid ISO date', () => {
    const out = formatDate('2026-09-20T14:00:00.000Z');
    expect(out).not.toBe('—');
    expect(typeof out).toBe('string');
  });

  it('returns an em dash for falsy input', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('')).toBe('—');
    expect(formatDate(undefined)).toBe('—');
  });
});

describe('isImagePath', () => {
  it('accepts http(s) and root-relative paths', () => {
    expect(isImagePath('https://pub-xxx.r2.dev/covers/a.jpg')).toBe(true);
    expect(isImagePath('http://localhost:5173/covers/a.svg')).toBe(true);
    expect(isImagePath('/covers/example.svg')).toBe(true);
  });

  it('rejects empty, null and bare filenames', () => {
    expect(isImagePath('')).toBe(false);
    expect(isImagePath(null)).toBe(false);
    expect(isImagePath(undefined)).toBe(false);
    expect(isImagePath('cover.jpg')).toBe(false);
  });
});

describe('normalizeBook', () => {
  it('casts price strings to numbers', () => {
    const b = normalizeBook({ price: '70.00', old_price: '85.50', title_ar: 'x' });
    expect(b.price).toBe(70);
    expect(b.old_price).toBe(85.5);
  });

  it('defaults missing prices and nulls empty old_price', () => {
    const b = normalizeBook({ title_ar: 'x' });
    expect(b.price).toBe(0);
    expect(b.old_price).toBeNull();
  });

  it('preserves all other fields', () => {
    const b = normalizeBook({ id: '1', title_ar: 'الداء والدواء', price: 70 });
    expect(b.id).toBe('1');
    expect(b.title_ar).toBe('الداء والدواء');
  });
});

describe('isSoldOut', () => {
  it('is sold out on manual flag even with stock', () => {
    expect(isSoldOut({ is_out_of_stock: true, stock_qty: 10 })).toBe(true);
  });

  it('is sold out when stock hits zero without the flag', () => {
    expect(isSoldOut({ is_out_of_stock: false, stock_qty: 0 })).toBe(true);
  });

  it('is available with stock and no flag', () => {
    expect(isSoldOut({ is_out_of_stock: false, stock_qty: 5 })).toBe(false);
  });

  it('treats unknown stock as available (demo/sample rows)', () => {
    expect(isSoldOut({ is_out_of_stock: false })).toBe(false);
  });

  it('treats a missing book as sold out', () => {
    expect(isSoldOut(null)).toBe(true);
    expect(isSoldOut(undefined)).toBe(true);
  });
});
