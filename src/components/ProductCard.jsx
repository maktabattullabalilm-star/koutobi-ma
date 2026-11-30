import { memo } from 'react';
import { Link } from 'react-router-dom';
import { formatPrice, isSoldOut, editionLabel } from '../lib/format';
import { useCart } from '../context/CartContext';
import { useToast } from './Toast';
import { useSiteContact } from '../hooks/useSiteContact';
import { bookInquiryLink } from '../lib/whatsapp';
import { IconCart, IconWhatsApp } from './icons';
import BookCover from './BookCover';
import PackCover from './PackCover';
import { Button } from '@/components/ui/button';

/**
 * A stacked cover is ~86% of a grid card, i.e. tiny at every breakpoint.
 * The 400w variant already covers these widths; claiming the full card width
 * made the browser fetch 800/1200w files for every bundle in the grid.
 */
const PACK_COVER_SIZES = '(max-width: 640px) 43vw, (max-width: 1024px) 28vw, 230px';

function ProductCard({ book, sizes, editionCount }) {
  const { add } = useCart();
  const { show } = useToast();
  const { whatsapp: waNumber } = useSiteContact();
  // Product-specific WhatsApp message: the buyer can ask about this exact
  // title without copying it, and sold-out books get a recovery path.
  const inquiryHref = waNumber ? bookInquiryLink(book, waNumber) : null;
  const discounted = book.old_price != null && book.old_price > book.price;
  const discountPct = discounted ? Math.round(((book.old_price - book.price) / book.old_price) * 100) : 0;
  const soldOut = isSoldOut(book);
  const productPath = book.product_type === 'bundle' ? `/pack/${book.id}` : `/book/${book.id}`;

  return (
    <div className="group card relative flex flex-col overflow-hidden border border-line/60 transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-lift">
      {/* cover */}
      <Link to={productPath} className="relative block aspect-680/960 overflow-hidden bg-gray-100">
        {/* Grid cards use the black bar below as their sold-out signal, so the
            wax seal on the cover is suppressed (showSeal={false}). */}
        {book.product_type === 'bundle' ? (
          <PackCover
            pack={book}
            alt={book.title_ar}
            className="absolute inset-0"
            sizes={PACK_COVER_SIZES}
            coverSizes={sizes}
          />
        ) : (
          <BookCover
            src={book.cover_image}
            alt={book.title_ar}
            className="absolute inset-0 h-full w-full"
            imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            sizes={sizes}
            soldOut={soldOut}
            showSeal={false}
          />
        )}
        {discounted && (
          <span className="absolute start-2 top-2 rounded-md bg-danger px-2 py-0.5 text-xs font-bold text-white">
            خصم <bdi dir="ltr">{discountPct}٪</bdi>
          </span>
        )}
        {book.is_new && (
          <span className="absolute end-2 top-2 rounded-md bg-brand px-2 py-0.5 text-xs font-bold text-white">
            جديد
          </span>
        )}
        {soldOut && (
          <span className="absolute inset-x-0 bottom-0 bg-black/70 py-1.5 text-center text-xs font-semibold text-white">
            نفدت الكمية
          </span>
        )}
        {editionCount > 1 && (
          <span
            className={`absolute start-2 rounded-md bg-white/95 px-2 py-0.5 text-xs font-bold text-ink shadow-sm ring-1 ring-black/5 ${
              soldOut ? 'bottom-9' : 'bottom-2'
            }`}
          >
            {editionLabel(editionCount)}
          </span>
        )}
      </Link>

      {/* body */}
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <span dir="auto" className="text-[11px] font-medium text-brand">
          {book.product_type === 'bundle' ? 'باقة' : book.category}
        </span>
        <Link
          to={productPath}
          dir="auto"
          className="clamp-2 min-h-12 text-[14px] font-semibold leading-6 text-ink hover:text-brand"
        >
          {book.title_ar}
        </Link>
        {/* Always rendered, always one line: an optional line would shift the price and the
            button row of that card relative to its neighbours in the same grid row. */}
        <span dir="auto" className="line-clamp-1 min-h-4 text-xs text-soft">
          {book.product_type === 'bundle' ? `تضم ${book.books?.length || 0} كتب` : book.author_ar || ''}
        </span>

        <div className="mt-auto flex items-center gap-2 pt-2">
          <span className="text-base font-bold text-brand">{formatPrice(book.price)}</span>
          {discounted && (
            <span className="text-xs text-soft line-through">{formatPrice(book.old_price)}</span>
          )}
        </div>

        {/* Fixed-height row. Sold-out and in-stock cards keep the same height, so buttons
            line up across the row instead of stepping up and down. */}
        <div className="mt-1 flex h-8 items-center gap-2">
          {soldOut && inquiryHref ? (
            <Button asChild className="flex-1">
              <a href={inquiryHref} target="_blank" rel="noopener noreferrer">
                <IconWhatsApp width={16} height={16} />
                اسأل عن توفره
              </a>
            </Button>
          ) : (
            <Button
              onClick={() => {
                if (soldOut) return;
                add(book);
                show('تمت الإضافة إلى السلة ✓');
              }}
              disabled={soldOut}
              aria-label={`أضف ${book.title_ar} إلى السلة`}
              className="flex-1"
            >
              <IconCart width={16} height={16} />
              {soldOut ? 'غير متوفر' : 'أضف للسلة'}
            </Button>
          )}
          {!soldOut && inquiryHref && (
            <Button asChild variant="outline" size="icon" className="shrink-0">
              <a
                href={inquiryHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`اسأل عن ${book.title_ar} عبر واتساب`}
                title="السؤال عن الكتاب"
              >
                <IconWhatsApp width={16} height={16} />
              </a>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(ProductCard);
