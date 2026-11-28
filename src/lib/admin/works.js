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
 * Candidate groups of the same work, from the books already in the catalogue.
 *
 * Pure and synchronous so it can be unit-tested and run over a full page of books with no
 * extra queries. Grouping is by normalized title AND normalized author: a bare title match
 * is far too noisy (every «القرآن الكريم» or «شرح …» volume would collapse into one work).
 * Author is also required — rows with no author never group.
 *
 * Suggestions only. Editions are a curatorial decision (the same title can be a different
 * work), so nothing here is applied without a human confirming it.
 */
export function adminSuggestWorkGroups(books = []) {
  const groups = new Map();
  for (const book of books) {
    if (!book?.id) continue;
    const title = directoryKey(book.title_ar);
    const author = directoryKey(book.author_ar);
    if (!title || !author) continue;
    const key = `${title}\u0000${author}`;
    const bucket = groups.get(key) || { key, title_ar: book.title_ar, author_ar: book.author_ar, books: [] };
    bucket.books.push(book);
    groups.set(key, bucket);
  }

  return [...groups.values()]
    .filter((group) => {
      if (group.books.length < 2) return false;
      // Already one work — nothing to suggest.
      const owned = new Set(group.books.map((book) => book.work_id).filter(Boolean));
      if (owned.size === 1 && group.books.every((book) => book.work_id === [...owned][0])) return false;
      return true;
    })
    .sort((a, b) => b.books.length - a.books.length);
}
