import { supabase } from '../supabase';
import { LOW_STOCK_AT } from '../constants';

/** Max rows per admin dropdown/list call — bounds the old fetch-everything pattern. */
export const ADMIN_PAGE_SIZE = 500;
/** Rows per page in the paged admin tables. */
export const ADMIN_LIST_PAGE_SIZE = 20;

function throwDb(error) {
  throw new Error(error?.message || 'تعذّر تحميل البيانات');
}

/**
 * Admin book list. Without `page` it keeps the old bounded limit (dropdowns).
 * With `page`, it fetches exactly one server-side page and attaches a
 * non-enumerable `total` so callers can render pagination without a second call.
 */
export async function adminGetBooks({
  limit = ADMIN_PAGE_SIZE,
  page,
  pageSize = ADMIN_LIST_PAGE_SIZE,
  q,
  status,
  stock,
  category,
} = {}) {
  let query = supabase
    .from('books')
    .select('*', page ? { count: 'exact' } : undefined)
    .order('created_at', { ascending: false });

  if (q && q.trim()) {
    const needle = q.trim().replace(/[%_,]/g, '');
    query = query.or(
      `title_ar.ilike.%${needle}%,author_ar.ilike.%${needle}%,publisher_ar.ilike.%${needle}%,isbn.ilike.%${needle}%`
    );
  }
  if (status === 'active') query = query.eq('is_active', true);
  if (status === 'hidden') query = query.eq('is_active', false);
  if (stock === 'in') query = query.gt('stock_qty', LOW_STOCK_AT);
  if (stock === 'low') query = query.gt('stock_qty', 0).lte('stock_qty', LOW_STOCK_AT);
  if (stock === 'out') query = query.or(`stock_qty.lte.0,is_out_of_stock.eq.true`);
  if (category && category !== 'all') query = query.contains('categories', [category]);

  if (page) {
    const from = (Math.max(1, Number(page) || 1) - 1) * pageSize;
    query = query.range(from, from + pageSize - 1);
  } else {
    query = query.limit(limit);
  }

  const { data, error, count } = await query;
  if (error) throwDb(error);
  const rows = data || [];
  if (page) Object.defineProperty(rows, 'total', { value: count ?? rows.length, enumerable: false });
  return rows;
}

export async function adminGetBook(id) {
  const { data, error } = await supabase.from('books').select('*').eq('id', id).maybeSingle();
  if (error) throwDb(error);
  return data || null;
}

export async function adminCreateBook(payload) {
  const { data, error } = await supabase.from('books').insert(payload).select().single();
  if (error) throwDb(error);
  return data;
}

export async function adminUpdateBook(id, payload) {
  const { data, error } = await supabase
    .from('books')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) throwDb(error);
  return data;
}

export async function adminDeleteBook(id) {
  const { error } = await supabase.from('books').delete().eq('id', id);
  if (error) throwDb(error);
}
