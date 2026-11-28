import { describe, expect, it } from 'vitest';
import { adminSuggestWorkGroups } from './works';

const book = (over = {}) => ({
  id: over.id || Math.random().toString(36).slice(2),
  title_ar: 'الداء والدواء',
  author_ar: 'ابن قيم الجوزية',
  publisher_ar: 'دار',
  price: 70,
  ...over,
});

describe('adminSuggestWorkGroups', () => {
  it('never suggests a single book', () => {
    expect(adminSuggestWorkGroups([book()])).toEqual([]);
  });

  it('groups editions that only differ by a " - publisher" suffix', () => {
    // Exactly how this catalogue stores editions.
    const groups = adminSuggestWorkGroups([
      book({
        id: 'a',
        title_ar: 'الداء والدواء - دار ابن الجوزي السعودية',
        publisher_ar: 'دار ابن الجوزي السعودية',
      }),
      book({ id: 'b', title_ar: 'الداء والدواء - دار ابن حزم', publisher_ar: 'دار ابن حزم' }),
      book({ id: 'c', title_ar: 'الداء والدواء - دار ابن كثير', publisher_ar: 'دار ابن كثير' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].books.map((b) => b.id).sort()).toEqual(['a', 'b', 'c']);
  });

  it('groups a bare title with its suffixed editions', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'الداء والدواء' }),
      book({ id: 'b', title_ar: 'الداء والدواء - دار الشامية' }),
    ]);
    expect(groups).toHaveLength(1);
  });

  it('groups when the author lives inside the title and author_ar is blank', () => {
    // 66 of the 69 blank-author rows look like this.
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'قصص الأنبياء - ابن كثير - 24\\17', author_ar: '' }),
      book({ id: 'b', title_ar: 'قصص الأنبياء - دار التقوى - 17\\24', author_ar: '' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].books).toHaveLength(2);
  });

  it('ignores harakat, alef forms, ta-marbuta and tatweel', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'الدَّاءُ وَالدَّوَاء - دار ابن حزم' }),
      book({ id: 'b', title_ar: 'الـــداء والدواء - دار طيبة' }),
    ]);
    expect(groups).toHaveLength(1);
  });

  it('does not group a different work that merely mentions the title', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'الداء والدواء - دار ابن حزم' }),
      book({ id: 'b', title_ar: 'تهذيب الداء والدواء - سلطان الناصر' }),
    ]);
    expect(groups).toEqual([]);
  });

  it('skips a generic head that is a format, not a work', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'مصحف تجويد - دار المعرفة' }),
      book({ id: 'b', title_ar: 'مصحف تجويد - دار أخرى' }),
    ]);
    expect(groups).toEqual([]);
  });

  it('does not suggest an implausibly large group as one work', () => {
    const rows = Array.from({ length: 13 }, (_, i) =>
      book({ id: `b${i}`, title_ar: `صحيح البخاري - دار ${i}` })
    );
    expect(adminSuggestWorkGroups(rows)).toEqual([]);
  });

  it('skips groups already sharing one work', () => {
    const rows = [
      book({ id: 'a', title_ar: 'الداء والدواء - دار ابن حزم', work_id: 'w1' }),
      book({ id: 'b', title_ar: 'الداء والدواء - دار طيبة', work_id: 'w1' }),
    ];
    expect(adminSuggestWorkGroups(rows)).toEqual([]);
  });

  it('still suggests when only some members share a work', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'الداء والدواء - دار ابن حزم', work_id: 'w1' }),
      book({ id: 'b', title_ar: 'الداء والدواء - دار طيبة', work_id: 'w1' }),
      book({ id: 'c', title_ar: 'الداء والدواء - دار ابن كثير' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].books).toHaveLength(3);
  });

  it('reports the most common author as a review hint', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'الرحيق المختوم - دار ابن حزم', author_ar: 'صفي الرحمن المباركفوري' }),
      book({ id: 'b', title_ar: 'الرحيق المختوم - دار التقوى', author_ar: 'صفي الرحمن المباركفوري' }),
      book({ id: 'c', title_ar: 'الرحيق المختوم - دار ابن كثير', author_ar: '' }),
    ]);
    expect(groups[0].author_ar).toBe('صفي الرحمن المباركفوري');
  });

  it('sorts the biggest groups first', () => {
    const groups = adminSuggestWorkGroups([
      book({ id: 'a', title_ar: 'كتاب الأول - دار أ' }),
      book({ id: 'b', title_ar: 'كتاب الأول - دار ب' }),
      book({ id: 'c', title_ar: 'كتاب الثاني - دار أ' }),
      book({ id: 'd', title_ar: 'كتاب الثاني - دار ب' }),
      book({ id: 'e', title_ar: 'كتاب الثاني - دار ج' }),
    ]);
    expect(groups.map((g) => g.books.length)).toEqual([3, 2]);
  });
});
