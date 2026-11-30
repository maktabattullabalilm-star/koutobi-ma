import { supabase } from './supabase';
import { normalizeBook } from './format';
import { HIDDEN_EDITION_SPECS_KEY, buildCategoryTree, parseHiddenEditionSpecs } from './catalog';
import { DataError, asFetchError } from './dataError';
import { cached, dedupe, invalidate } from './queryCache';
import {
  fetchBooks,
  fetchBundles,
  fetchCategories,
  fetchSettings,
  fetchWorkEditionCounts,
  fetchWorkEditions,
} from './catalogApi';

export { invalidate };

const NOT_CONFIGURED = 'تعذّر الاتصال بقاعدة البيانات — تحقّق من الإنترنت ثم أعد تحميل الصفحة';
// Catalog search/sort is client-side (Arabic-aware scoring across books and
// bundles), so the list must be complete. Bound it so a growing catalogue
// cannot turn into an unbounded download; today's catalogue is far below this.
const CATALOG_FETCH_LIMIT = 1000;

const TTL_CATEGORIES = 60 * 1000;
const TTL_BUNDLES = 5 * 60 * 1000;
/** Settings shown on a book page change rarely; one read serves many visits. */
const TTL_SETTINGS = 60 * 1000;

/** Fields a product card needs — `description_ar` alone is ~1 KB per row. */
const BOOK_CARD_FIELDS =
  'id, title_ar, subtitle_ar, author_ar, category, categories, publisher_ar, work_id, price, old_price, cover_image, stock_qty, is_out_of_stock, is_new, is_featured, created_at, updated_at';

/**
 * The catalogue must survive a database that has not run the works migration yet — the
 * client DB is applied by hand, so `work_id` may not exist for a while. Remembering the
 * miss avoids re-running a doomed query on every catalog load.
 */
let workColumnMissing = false;
function stripWorkColumn(fields) {
  return fields
    .split(',')
    .map((f) => f.trim())
    .filter((f) => f && f !== 'work_id')
    .join(', ');
}

// ---------- Catalog (customer side) ----------

/** Attach ordered gallery rows to books. A failed read throws (no silent gap). */
async function attachImages(books) {
  const sb = supabase;
  if (!sb || !books.length) return books;
  try {
    const { data, error } = await sb
      .from('book_images')
      .select('book_id, url, position')
      .in(
        'book_id',
        books.map((b) => b.id)
      )
      .order('position', { ascending: true });
    if (error) throw error;
    const byBook = {};
    (data || []).forEach((img) => {
      (byBook[img.book_id] = byBook[img.book_id] || []).push(img);
    });
    return books.map((b) => ({ ...b, images: byBook[b.id] || [] }));
  } catch (error) {
    throw asFetchError(error);
  }
}

/**
 * Slim index used by the header's live search suggestions (backlog 32).
 * Loaded once per session (5-minute TTL) so typing is instant and every page
 * does not re-download the catalogue. Ranking happens client-side with the
 * Arabic-aware scorer in `search.js`.
 */
const SEARCH_INDEX_TTL = 5 * 60 * 1000;
const SEARCH_INDEX_FIELDS =
  'id, title_ar, subtitle_ar, author_ar, category, categories, publisher_ar, isbn, cover_image, price, old_price, stock_qty, is_out_of_stock, created_at';
let searchIndexCache = null;

export async function getBookSearchIndex() {
  const sb = supabase;
  if (!sb) throw new DataError('fetch');
  if (searchIndexCache && Date.now() - searchIndexCache.at < SEARCH_INDEX_TTL) {
    return searchIndexCache.promise;
  }

  const promise = (async () => {
    const { data, error } = await sb
      .from('books')
      .select(SEARCH_INDEX_FIELDS)
      .eq('is_active', true)
      .limit(1000);
    if (error) throw error;
    return (data || []).map(normalizeBook);
  })();

  searchIndexCache = { at: Date.now(), promise };
  try {
    return await promise;
  } catch (error) {
    searchIndexCache = null;
    throw asFetchError(error);
  }
}

export function getBooks({ category, categories, q, author, publisher, limit, withImages = false } = {}) {
  return dedupe(
    `books:${JSON.stringify({ category, categories, q, author, publisher, limit, withImages })}`,
    () => readBooks({ category, categories, q, author, publisher, limit, withImages })
  );
}

async function readBooks({ category, categories, q, author, publisher, limit, withImages }) {
  const sb = supabase;
  if (!sb) throw new Error(NOT_CONFIGURED);

  const scope = Array.isArray(categories) ? categories.filter(Boolean) : [];
  const authorName = String(author || '').trim();
  const publisherName = String(publisher || '').trim();
  const isDefaultRead =
    !scope.length &&
    (!category || category === 'all') &&
    !(q && q.trim()) &&
    !authorName &&
    !publisherName &&
    !limit;

  // The unfiltered catalogue — by far the most requested read — goes through the edge cache.
  // Anything filtered stays direct, so a cached full list can never masquerade as a search
  // result. If the proxy fails we fall through to the direct read rather than blanking.
  if (isDefaultRead && !workColumnMissing) {
    try {
      const rows = await fetchBooks();
      if (Array.isArray(rows)) {
        const normalized = rows.map(normalizeBook);
        return withImages ? attachImages(normalized) : normalized;
      }
    } catch {
      // fall through to the direct read
    }
  }

  const build = (fields) => {
    let query = sb
      .from('books')
      .select(fields)
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    if (scope.length) query = query.overlaps('categories', scope);
    else if (category && category !== 'all') query = query.contains('categories', [category]);
    // Author / publisher hub pages: exact match on the stored display name.
    if (authorName) query = query.eq('author_ar', authorName);
    if (publisherName) query = query.eq('publisher_ar', publisherName);
    if (q && q.trim()) {
      const needle = q.trim().replace(/[%_,]/g, '');
      query = query.or(`title_ar.ilike.%${needle}%,author_ar.ilike.%${needle}%`);
    }
    return query.limit(limit || CATALOG_FETCH_LIMIT);
  };

  let { data, error } = await build(workColumnMissing ? stripWorkColumn(BOOK_CARD_FIELDS) : BOOK_CARD_FIELDS);
  // A database without the works migration: retry once without work_id and remember it.
  if (error && /work_id/.test(error.message)) {
    workColumnMissing = true;
    ({ data, error } = await build(stripWorkColumn(BOOK_CARD_FIELDS)));
  }
  if (error) throw new Error(error.message);
  const rows = (data || []).map(normalizeBook);
  // Gallery rows are only read on the book page — never pay for them on a list.
  return withImages ? attachImages(rows) : rows;
}

function normalizeBundle(row) {
  const books = row.bundle_offer_books || [];
  const stockQty = books.length ? Math.min(...books.map((item) => Number(item.books?.stock_qty || 0))) : 0;
  return {
    ...row,
    product_type: 'bundle',
    title_ar: row.name_ar,
    price: Number(row.bundle_price),
    old_price: Number(row.component_total || 0) || null,
    stock_qty: stockQty,
    is_out_of_stock: stockQty < 1,
    cover_image: row.cover_image || books[0]?.books?.cover_image || null,
    books,
  };
}

export function getBundles() {
  return cached('bundles', TTL_BUNDLES, readBundles);
}

async function readBundles() {
  // Served through the Worker's edge cache: identical for every visitor, so Supabase is no
  // longer queried once per shopper.
  let rows;
  try {
    rows = await fetchBundles();
  } catch {
    throw new DataError('fetch');
  }
  if (!Array.isArray(rows)) throw new DataError('fetch');
  return rows.map((row) =>
    normalizeBundle({
      ...row,
      component_total: row.bundle_offer_books?.reduce((sum, item) => sum + Number(item.books?.price || 0), 0),
    })
  );
}
/** One offer only: PackDetail used to download the whole bundle catalogue. */
export async function getBundle(id) {
  const sb = supabase;
  if (!sb) throw new DataError('fetch');
  const now = new Date().toISOString();
  const { data, error } = await sb
    .from('bundle_offers')
    .select(
      '*, bundle_offer_books(book_id, books(title_ar, author_ar, cover_image, stock_qty, price, category, categories))'
    )
    .eq('id', id)
    .eq('is_active', true)
    .or(`starts_at.is.null,starts_at.lte.${now}`)
    .or(`ends_at.is.null,ends_at.gt.${now}`)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return normalizeBundle({
    ...data,
    component_total: data.bundle_offer_books?.reduce((sum, item) => sum + Number(item.books?.price || 0), 0),
  });
}

export async function getBook(id) {
  const sb = supabase;
  if (!sb) throw new Error(NOT_CONFIGURED);

  const { data, error } = await sb.from('books').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const [withImages] = await attachImages([normalizeBook(data)]);
  return withImages;
}

export function getCategories() {
  return cached('categories', TTL_CATEGORIES, readCategories);
}

async function readCategories() {
  try {
    // Categories come through the edge cache. `counts` is the aggregate from
    // category_book_counts(); a database without that RPC returns none, and the client falls
    // back to counting locally only in that case.
    const payload = await fetchCategories();
    if (!payload || !Array.isArray(payload.categories)) throw new DataError('fetch');
    const { categories: cats, counts: aggregate } = payload;

    const counts = {};
    if (Array.isArray(aggregate) && aggregate.length) {
      aggregate.forEach((row) => {
        if (row?.name) counts[row.name] = Number(row.book_count) || 0;
      });
    } else {
      const sb = supabase;
      if (!sb) throw new DataError('fetch');
      const { data: bookRows, error: booksErr } = await sb
        .from('books')
        .select('categories')
        .eq('is_active', true);
      if (booksErr) throw booksErr;
      (bookRows || []).forEach((b) => {
        (b.categories || []).forEach((name) => {
          if (name) counts[name] = (counts[name] || 0) + 1;
        });
      });
    }
    // Flat display order (depth-first) with direct and subtree counts.
    const decorate = (nodes, depth) =>
      nodes.flatMap((node) => {
        const children = decorate(node.children || [], depth + 1);
        const count = counts[node.name_ar] || 0;
        const totalCount = count + children.reduce((sum, child) => sum + child.totalCount, 0);
        return [
          {
            id: node.id,
            name: node.name_ar,
            parentId: node.parent_id ?? null,
            depth,
            childCount: (node.children || []).length,
            count,
            totalCount,
          },
          ...children,
        ];
      });
    const result = decorate(buildCategoryTree(cats), 0);
    // Distinct active-book total. Per-category counts overlap now that a book can belong to
    // several categories, so the "all" chip uses this instead. The edge payload carries it.
    const totalBooks =
      Number(payload.totalBooks) ||
      (Array.isArray(aggregate) ? aggregate.reduce((sum, row) => sum + (Number(row.book_count) || 0), 0) : 0);
    Object.defineProperty(result, 'totalBooks', { value: totalBooks, enumerable: false });
    return result;
  } catch (error) {
    throw asFetchError(error);
  }
}

/**
 * The intro blurb for one author/publisher hub page, from the canonical directory.
 *
 * Books carry the name as text; the directory table holds the optional `bio` an admin
 * wrote. A book whose author was never added to the directory (or a missing column on an
 * un-migrated DB) simply has no intro — never an error, so the page still lists its books.
 */
export function getDirectoryProfile(kind, name) {
  const clean = String(name || '').trim();
  if (!clean || (kind !== 'author' && kind !== 'publisher')) return Promise.resolve(null);
  const table = kind === 'author' ? 'authors' : 'publishers';
  return cached(`directory-profile:${kind}:${clean}`, TTL_SETTINGS, async () => {
    const sb = supabase;
    if (!sb) return null;
    try {
      const { data, error } = await sb.from(table).select('name_ar, bio').eq('name_ar', clean).maybeSingle();
      if (error) return null;
      return data || null;
    } catch {
      return null;
    }
  });
}

/**
 * The two settings a book page needs, in ONE request.
 *
 * BookDetail used to ask for the quantity default and the hidden specs separately — two
 * app_settings round-trips per book view for two tiny values. Cached because they are
 * identical for every visitor.
 */
export function getBookPageSettings() {
  return cached('book-page-settings', TTL_SETTINGS, async () => {
    try {
      // One edge-cached request for both settings.
      const data = await fetchSettings(['show_quantity_default', HIDDEN_EDITION_SPECS_KEY]);
      const byKey = Object.fromEntries((data || []).map((row) => [row.key, row.value]));
      return {
        showQtyDefault: byKey.show_quantity_default === 'show' ? 'show' : 'hide',
        hiddenSpecs: parseHiddenEditionSpecs(byKey[HIDDEN_EDITION_SPECS_KEY]),
      };
    } catch (error) {
      throw asFetchError(error);
    }
  });
}

/** Public read of the edition specs hidden from the book page. Missing row = none. */
export function getHiddenEditionSpecs() {
  return getBookPageSettings().then((settings) => settings.hiddenSpecs);
}

/**
 * Sibling editions of a work, cheapest first so the strip doubles as a price comparison.
 * Cached: switching between editions of the same work reuses one read instead of refetching.
 * A missing work column/RPC (an un-migrated DB) must never break the book page, so callers
 * treat a failure as "no editions".
 */
const TTL_EDITIONS = 60 * 1000;

export function getWorkEditions(workId) {
  if (!workId) return Promise.resolve([]);
  return cached(`editions:${workId}`, TTL_EDITIONS, async () => {
    try {
      const data = await fetchWorkEditions(workId);
      return (Array.isArray(data) ? data : []).map(normalizeBook);
    } catch {
      throw new DataError('fetch');
    }
  });
}

/** One row per work → Map<work_id, count>, for the «N طبعات» badge. Never throws. */
export function getWorkEditionCounts() {
  return cached('edition-counts', TTL_CATEGORIES, async () => {
    try {
      const data = await fetchWorkEditionCounts();
      if (!Array.isArray(data)) return {};
      return Object.fromEntries(data.map((row) => [row.work_id, row.edition_count]));
    } catch {
      return {};
    }
  });
}

export async function getRelatedBooks(book, limit = 4) {
  const scope =
    Array.isArray(book?.categories) && book.categories.length
      ? book.categories
      : book?.category
        ? [book.category]
        : [];
  if (!scope.length) return [];
  // Ask the server for a bounded page; related cards only need cover images.
  const all = await getBooks({ categories: scope, limit: limit + 1, withImages: true });
  return all.filter((b) => b.id !== book.id).slice(0, limit);
}

/** Public storefront read of the quantity-visibility default. Missing row = hide. */
export function getShowQtyDefault() {
  return getBookPageSettings().then((settings) => settings.showQtyDefault);
}

// ---------- Orders (cash on delivery) ----------
// Prices are NEVER trusted from the browser: only id+qty are sent,
// the server re-reads books.price, validates stock, computes total,
// and inserts order + items + stock decrement atomically (backlog 08).
const ORDER_RPC_ERRORS = [
  [/rate limited/i, 'لقد تجاوزت عدد المحاولات — حاول مجددًا بعد ساعة'],
  [/bad phone/i, 'أدخل رقم هاتف مغربي صحيح (مثال: 0612345678)'],
  [/bad name/i, 'الرجاء إدخال الاسم كاملاً'],
  [/bad address/i, 'أدخل عنواناً تفصيلياً لضمان التوصيل'],
  [/bad city/i, 'أدخل اسم مدينة صحيح'],
  [/bad notes/i, 'الملاحظات طويلة جدًا'],
  [/bad items|bad qty/i, 'محتوى السلة غير صالح — حدّث الصفحة وحاول مجددًا'],
  [/book not found|book inactive/i, 'أحد الكتب لم يعد متوفرًا — حدّث السلة وحاول مجددًا'],
  [/bundle unavailable/i, 'هذه الباقة لم تعد متوفرة — حدّث السلة وحاول مجددًا'],
  [/out of stock: (.*)/i, 'نفدت كمية «$1» — أزلها من السلة وأعد المحاولة'],
  [/over stock: (.*) asked (\d+) have (\d+)/i, 'الكمية المتوفرة من «$1» هي $3 فقط — عدّل السلة وحاول مجددًا'],
  [/invalid coupon/i, 'رمز الخصم غير صالح أو منتهٍ'],
  [/coupon exhausted/i, 'تم استهلاك جميع استخدامات هذا الكوبون'],
  [/coupon phone limit/i, 'استُخدم هذا الكوبون مسبقاً مع رقم الهاتف نفسه'],
  [/coupon minimum/i, 'لم يصل الطلب إلى الحد الأدنى لاستخدام الكوبون'],
];

function mapOrderError(message) {
  const msg = String(message || '');
  for (const [re, ar] of ORDER_RPC_ERRORS) {
    const m = msg.match(re);
    if (m) {
      let out = ar;
      m.slice(1).forEach((g, i) => {
        out = out.replace(`$${i + 1}`, g);
      });
      return out;
    }
  }
  return 'تعذّر إرسال الطلب — حاول مجددًا';
}

export async function createOrder({ name, phone, address, city, notes, items, couponCode = '' }) {
  if (!supabase) throw new Error(NOT_CONFIGURED);

  const p_items = items.map((it) =>
    it.product_type === 'bundle' ? { bundle_id: it.id, qty: it.qty } : { book_id: it.id, qty: it.qty }
  );
  const { data, error } = await supabase.rpc('create_order_with_offers', {
    p_name: name,
    p_phone: phone,
    p_address: address,
    p_city: city || null,
    p_notes: notes || null,
    p_items,
    p_coupon_code: couponCode.trim().toUpperCase() || null,
  });
  if (error) throw new Error(mapOrderError(error.message));
  return {
    id: data.id,
    total: Number(data.total),
    adjusted: [],
    discountTotal: Number(data.discount_total || 0),
    bundleDiscountTotal: Number(data.bundle_discount_total || 0),
  };
}
