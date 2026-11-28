import { describe, expect, it } from 'vitest';
import { adminSuggestWorkGroups } from './works';

const book = (over = {}) => ({
  id: over.id || Math.random().toString(36).slice(2),
  title_ar: 'الداء والدواء',
  author_ar: 'ابن القيم',
  publisher_ar: 'دار',
  price: 70,
  ...over,
});

describe('adminSuggestWorkGroups', () => {
  it('never suggests a single book', () => {
    expect(adminSuggestWorkGroups([book()])).toEqual([]);
  });

  it('groups the same title by the same author', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', publisher_ar: 'دار ابن الجوزي' }),
      book({ id: 'b', publisher_ar: 'دار طيبة' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].books.map((b) => b.id).sort()).toEqual(['a', 'b']);
  });

  it('ignores harakat, alef forms, ta-marbuta and tatweel', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'الدَّاءُ وَالدَّوَاء', author_ar: 'ابن القيّم' }),
      book({ id: 'b', title_ar: 'الـــداء والدواء', author_ar: 'ابن القيم' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].books).toHaveLength(2);
  });

  it('does not merge the same title from a different author', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'الأربعون النووية', author_ar: 'النووي' }),
      book({ id: 'b', title_ar: 'الأربعون النووية', author_ar: 'ابن حجر' }),
    ]);
    expect(groups).toEqual([]);
  });

  it('never groups books with no author — a bare title is too noisy', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'القرآن الكريم', author_ar: '' }),
      book({ id: 'b', title_ar: 'القرآن الكريم', author_ar: null }),
    ]);
    expect(groups).toEqual([]);
  });

  it('skips groups already sharing one work', () => {
    const rows = [book({ id: 'a', work_id: 'w1' }), book({ id: 'b', work_id: 'w1' })];
    expect(adminSuggestWorkGroups(rows)).toEqual([]);
  });

  it('still suggests when only some members share a work', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', work_id: 'w1' }),
      book({ id: 'b', work_id: 'w1' }),
      book({ id: 'c' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].books).toHaveLength(3);
  });

  it('sorts the biggest groups first', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'كتاب أ', author_ar: 'مؤلف' }),
      book({ id: 'b', title_ar: 'كتاب أ', author_ar: 'مؤلف' }),
      book({ id: 'c', title_ar: 'كتاب ب', author_ar: 'مؤلف' }),
      book({ id: 'd', title_ar: 'كتاب ب', author_ar: 'مؤلف' }),
      book({ id: 'e', title_ar: 'كتاب ب', author_ar: 'مؤلف' }),
    ]);
    expect(groups.map((g) => g.books.length)).toEqual([3, 2]);
  });
});
