import { CURRENCY, LOCALE } from './i18n';

const CURRENCY_SUFFIX = { MAD: 'درهم' };

// Intl.NumberFormat construction is the expensive part, and formatPrice runs once
// or twice per product card — build it once per locale, not per call.
const NUMBER_FORMATS = new Map();
function numberFormat(locale) {
  let fmt = NUMBER_FORMATS.get(locale);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    NUMBER_FORMATS.set(locale, fmt);
  }
  return fmt;
}

export function formatPrice(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return numberFormat(LOCALE).format(Number(n)) + ` ${CURRENCY_SUFFIX[CURRENCY] || CURRENCY}`;
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}

/**
 * Arabic count for «طبعة». The dual form is a real word, not a suffix — «2 طبعتان» or
 * «2 طبعات» both read wrong, so 1 and 2 get their own labels.
 */
export function editionLabel(n) {
  const count = Number(n) || 0;
  if (count <= 1) return 'طبعة واحدة';
  if (count === 2) return 'طبعتان';
  if (count <= 10) return `${count} طبعات`;
  return `${count} طبعة`;
}

export function isImagePath(v) {
  return Boolean(v && (v.startsWith('http') || v.startsWith('/')));
}

export function normalizeBook(row) {
  const categories =
    Array.isArray(row.categories) && row.categories.length
      ? row.categories
      : row.category
        ? [row.category]
        : [];
  return {
    ...row,
    price: Number(row.price || 0),
    old_price: row.old_price ? Number(row.old_price) : null,
    images: Array.isArray(row.images) ? row.images : [],
    categories,
  };
}

/**
 * Single source of truth for availability. A book is sold out when the admin
 * flagged it manually OR its stock ran out. Unknown stock (demo/sample rows
 * without stock_qty) never counts as sold out.
 */
export function isSoldOut(book) {
  if (!book) return true;
  if (book.is_out_of_stock) return true;
  if (book.stock_qty == null) return false;
  return Number(book.stock_qty) <= 0;
}
