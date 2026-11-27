import { supabase } from '../supabase';
import { ADMIN_PAGE_SIZE, ADMIN_LIST_PAGE_SIZE } from './books';

function throwDb(error) {
  throw new Error(error?.message || 'تعذّر تحميل البيانات');
}

/**
 * Admin order list. With `page` it fetches one server-side page and attaches a
 * non-enumerable `total`; without it, the old bounded limit is kept.
 */
export async function adminGetOrders({
  limit = ADMIN_PAGE_SIZE,
  page,
  pageSize = ADMIN_LIST_PAGE_SIZE,
  status,
} = {}) {
  let query = supabase
    .from('orders')
    .select('*, order_items(*)', page ? { count: 'exact' } : undefined)
    .order('created_at', { ascending: false });
  if (status && status !== 'all') query = query.eq('status', status);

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

export async function adminUpdateOrderStatus(id, status) {
  const { error } = await supabase.rpc('admin_set_order_status', { p_order_id: id, p_status: status });
  if (error) throwDb(error);
}

/** Status counts for the filter tabs — reads only the status column. */
export async function adminGetOrderCounts() {
  const { data, error } = await supabase.from('orders').select('status');
  if (error) throwDb(error);
  const counts = { all: data?.length || 0, new: 0, contacted: 0, delivered: 0, cancelled: 0 };
  (data || []).forEach((row) => {
    counts[row.status] = (counts[row.status] || 0) + 1;
  });
  return counts;
}

/** Counts/revenue from aggregates — never downloads the books or orders tables. */
export async function adminStats() {
  const [books, orders, fresh, contacted, delivered] = await Promise.all([
    supabase.from('books').select('*', { count: 'exact', head: true }),
    supabase.from('orders').select('*', { count: 'exact', head: true }),
    supabase.from('orders').select('*', { count: 'exact', head: true }).eq('status', 'new'),
    supabase.from('orders').select('*', { count: 'exact', head: true }).eq('status', 'contacted'),
    supabase.from('orders').select('total').eq('status', 'delivered'),
  ]);
  const errors = [books.error, orders.error, fresh.error, contacted.error, delivered.error].filter(Boolean);
  if (errors.length) throwDb(errors[0]);
  return {
    books: books.count || 0,
    orders: orders.count || 0,
    pending: (fresh.count || 0) + (contacted.count || 0),
    revenue: (delivered.data || []).reduce((sum, row) => sum + Number(row.total || 0), 0),
  };
}
