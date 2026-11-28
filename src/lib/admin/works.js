import { supabase } from '../supabase';
import { directoryKey } from './directories';

function throwDb(error) {
  throw new Error(error?.message || 'تعذّر تحميل البيانات');
}

/** Works (grouped editions) with their member count. */
export async function adminGetWorks() {
  const { data, error } = await supabase
    .from('book_works')
    .select('id, title_ar, sort, created_at, books(id)')
    .order('created_at', { ascending: false });
  if (error) throwDb(error);
  return (data || []).map((row) => ({
    id: row.id,
    title_ar: row.title_ar,
    sort: row.sort,
    created_at: row.created_at,
    count: (row.books || []).length,
  }));
}

export async function adminCreateWork(title_ar) {
  const { data, error } = await supabase
    .from('book_works')
    .insert({ title_ar: String(title_ar || '').trim() || 'مجموعة طبعات' })
    .select()
    .single();
  if (error) throwDb(error);
  return data;
}

export async function adminDeleteWork(id) {
  const { error } = await supabase.from('book_works').delete().eq('id', id);
  if (error) throwDb(error);
}

/** Put these books in the given work. */
export async function adminLinkBooks(workId, bookIds) {
  if (!workId || !bookIds?.length) return;
  const { error } = await supabase.from('books').update({ work_id: workId }).in('id', bookIds);
  if (error) throwDb(error);
}

/**
 * Remove one book from its work. If that leaves the work with fewer than two members it is
 * dissolved — a work of one edition is meaningless, and leaving it behind would strand a
 * row in the admin's work pickers forever.
 */
export async function adminUnlinkBook(bookId) {
  const { data: book, error: readError } = await supabase
    .from('books')
    .select('work_id')
    .eq('id', bookId)
    .maybeSingle();
  if (readError) throwDb(readError);
  const workId = book?.work_id;
  if (!workId) return;

  const { count, error: countError } = await supabase
    .from('books')
    .select('id', { count: 'exact', head: true })
    .eq('work_id', workId);
  if (countError) throwDb(countError);

  if ((count ?? 0) > 2) {
    const { error } = await supabase.from('books').update({ work_id: null }).eq('id', bookId);
    if (error) throwDb(error);
    return;
  }
  // 2 members → unlinking leaves 1, so dissolve the whole work.
  const { error: clearError } = await supabase.from('books').update({ work_id: null }).eq('work_id', workId);
  if (clearError) throwDb(clearError);
  await adminDeleteWork(workId);
}

/**
 * A title repeated more than a handful of times is a generic noun, not one work: «مصحف
 * تجويد» occurs 31 times (different mushafs) and «القرآن» 5 times. Verified against the live
 * catalogue — at 32 members any group is suspect, so overly large ones are split by publisher
 * instead of being suggested as one work.
 */
const MAX_WHOLE_GROUP = 12;

/** Below this many normalized characters a title head carries no identifying information. */
const MIN_HEAD_LENGTH = 8;

/** Heads that are a format, not a work: any set of mushafs/prints is not one book. */
const GENERIC_HEADS = new Set(['مصحف', 'مصحف تجويد', 'القران', 'القران الكريم', 'قران']);

/**
 * The head of a title, i.e. everything before the first ` - ` separator.
 *
 * Titles in this catalogue embed the publisher, author and size after a separator —
 * «الداء والدواء - دار ابن حزم», «قصص الأنبياء - ابن كثير - 24\17» — which is exactly what
 * distinguishes editions. 371 of 461 active books do this, so grouping on the whole title
 * would find almost nothing: for الداء والدواء it finds 0 of its 10 editions.
 */
function headKey(title) {
  return directoryKey(String(title || '').split(' - ')[0]);
}

/** Groups per page on the suggested-editions screen. */
export const WORK_GROUPS_PAGE_SIZE = 20;

/**
 * One page of suggested edition groups, computed and paged server-side.
 *
 * Grouping has to see the whole catalogue — a duplicate pair whose members land on different
 * pages of a client-side page loop would never be found — so the grouping runs in the
 * `admin_suggest_work_groups` RPC and only one page of groups crosses the wire. The function
 * applies the same rules as `adminSuggestWorkGroups`: title head, min length, generic-head
 * denylist, 2..12 members, and already-linked groups excluded.
 */
export async function adminGetSuggestedWorkGroups({ page = 1, pageSize = WORK_GROUPS_PAGE_SIZE } = {}) {
  const size = Math.max(1, Number(pageSize) || WORK_GROUPS_PAGE_SIZE);
  const from = (Math.max(1, Number(page) || 1) - 1) * size;
  const { data, error } = await supabase.rpc('admin_suggest_work_groups', {
    p_limit: size,
    p_offset: from,
  });
  if (error) throwDb(error);
  const list = Array.isArray(data) ? data : [];
  const rows = list.map((row) => ({
    key: row.head,
    title_ar: row.title_ar,
    author_ar: row.author_ar || '',
    books: row.books || [],
  }));
  const total = Number(list[0]?.total_count ?? 0);
  return { groups: rows, total };
}

/** Sibling editions of one work — small and bounded, never the whole catalogue. */
export async function adminGetWorkEditions(workId, excludeId) {
  if (!workId) return [];
  const { data, error } = await supabase
    .from('books')
    .select(
      'id, title_ar, author_ar, publisher_ar, pages, price, cover_image, stock_qty, is_out_of_stock, work_id'
    )
    .eq('work_id', workId)
    .order('price', { ascending: true });
  if (error) throwDb(error);
  return (data || []).filter((book) => book.id !== excludeId);
}

/**
 * Candidate groups of the same work, computed in the browser.
 *
 * Kept for tests and for callers that already hold the full list. The admin screen uses the
 * RPC above instead, because paging a 20-row slice through this would miss most duplicates.
 *
 * Pure and synchronous so it is unit-testable.
 *
 * Grouping is by the title *head* only, never by author or publisher:
 * - the publisher is what makes rows editions of each other, so keying on it would group
 *   nothing;
 * - the author is unreliable here — most rows carry it inside the title and leave `author_ar`
 *   empty (66 of the 69 blank-author rows do), so requiring an author match drops most real
 *   editions. For الداء والدواء that is 1 blank author row out of 10 real editions.
 *
 * Filters, each derived from the live catalogue:
 * - heads shorter than `MIN_HEAD_LENGTH` are too generic to group on;
 * - `GENERIC_HEADS` are a format, not a work (31 different mushafs share one head);
 * - a group larger than `MAX_WHOLE_GROUP` must be a generic noun, so it is not suggested.
 *
 * Suggestions only. Editions are a curatorial decision — «تهذيب الداء والدواء» is a different
 * work — so nothing is applied without a human confirming each member.
 */
export function adminSuggestWorkGroups(books = []) {
  const groups = new Map();
  for (const book of books) {
    if (!book?.id) continue;
    const head = headKey(book.title_ar);
    if (head.length < MIN_HEAD_LENGTH || GENERIC_HEADS.has(head)) continue;
    const bucket = groups.get(head) || { key: head, title_ar: head, author_ar: '', books: [] };
    bucket.books.push(book);
    groups.set(head, bucket);
  }

  return [...groups.values()]
    .filter((group) => {
      if (group.books.length < 2 || group.books.length > MAX_WHOLE_GROUP) return false;
      // Already one work — nothing to suggest.
      const owned = new Set(group.books.map((book) => book.work_id).filter(Boolean));
      if (owned.size === 1 && group.books.every((book) => book.work_id === [...owned][0])) return false;
      // The author is a hint for the reviewer, not part of the key: use the most common
      // non-empty value.
      group.author_ar = mostCommon(group.books.map((book) => book.author_ar));
      return true;
    })
    .sort((a, b) => b.books.length - a.books.length);
}

/** Most frequent truthy value, for display only. */
function mostCommon(values) {
  const counts = new Map();
  for (const value of values) {
    const key = String(value || '').trim();
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  let best = '';
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}
