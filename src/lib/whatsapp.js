import { formatPrice } from './format';
import { whatsappLink } from './config';

/**
 * Single home for every WhatsApp message template (backlog 22).
 * All links go through `whatsappLink` (encoding-safe) and return null when the
 * store has no configured number.
 *
 * The store name is set once by `StoreIdentityProvider` (no bundled identity);
 * messages stay neutral when it is empty.
 */

let storeName = '';

/** Called by the identity provider after loading the DB brand row. */
export function setWhatsAppStoreName(name) {
  storeName = String(name || '').trim();
}

function fromStore() {
  return storeName ? ` من ${storeName}` : '';
}

export function generalInquiryLink(kind = 'question', numberOverride) {
  // Back-compat: generalInquiryLink(number) treats a digits-like first arg as the override.
  if (
    typeof kind === 'string' &&
    /[0-9+][0-9+\s-]{7,}/.test(kind) &&
    !['question', 'book', 'search', 'order'].includes(kind)
  ) {
    numberOverride = kind;
    kind = 'question';
  }
  const msg =
    kind === 'book'
      ? `السلام عليكم، أريد طلب كتاب${fromStore()} 📚`
      : kind === 'search'
        ? `السلام عليكم، أبحث عن كتاب معيّن${fromStore()} 📚`
        : kind === 'order'
          ? `السلام عليكم، أريد الاستفسار عن الطلب${fromStore()} 🛒`
          : `السلام عليكم، لديّ سؤال حول المتجر${fromStore()} 🌱`;
  return whatsappLink(msg, numberOverride);
}

/** Product-aware enquiry: carries the exact title/author/ISBN the buyer saw. */
export function bookInquiryMessage(book) {
  const title = String(book?.title_ar || 'كتاب').trim();
  const details = [
    `السلام عليكم، أريد الاستفسار عن ${title}`,
    book?.author_ar && `للكاتب ${book.author_ar}`,
    book?.isbn && `ISBN ${book.isbn}`,
  ]
    .filter(Boolean)
    .join(' — ');
  return `${details}${fromStore()} 📚`;
}

export function bookInquiryLink(book, numberOverride) {
  return whatsappLink(bookInquiryMessage(book), numberOverride);
}

export function checkoutOrderLink(
  { items = [], total = 0, name = '', phone = '', address = '' },
  numberOverride
) {
  return whatsappLink(
    `السلام عليكم، أريد تأكيد الطلب التالي:\n${items.map((it) => `• ${it.title} (×${it.qty}) — ${formatPrice(it.price * it.qty)}`).join('\n')}\nالإجمالي: ${formatPrice(total)}\nالاسم: ${name}\nالهاتف: ${phone}\nالعنوان: ${address}`,
    numberOverride
  );
}

export function thankYouConfirmLink({ orderId = '', name = '', phone = '' }, numberOverride) {
  return whatsappLink(
    `السلام عليكم، أؤكد طلبي رقم ${orderId || ''} ${name ? `باسم ${name}` : ''} ${phone ? `(${phone})` : ''}.`,
    numberOverride
  );
}

export function adminOrderFollowupLink(order, numberOverride) {
  const items = (order.order_items || []).map((it) => `• ${it.title_ar} (×${it.quantity})`).join('\n');
  return whatsappLink(
    `السلام عليكم ${order.customer_name} 🌱، بخصوص طلبكم${fromStore()}:\n${items}\nالإجمالي: ${formatPrice(order.total)}`,
    numberOverride
  );
}

export function orderWhatsApp(order, numberOverride) {
  return adminOrderFollowupLink(order, numberOverride);
}
