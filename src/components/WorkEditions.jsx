import { Link } from 'react-router-dom';
import BookCover from './BookCover';
import { editionLabel, formatPrice, isSoldOut } from '../lib/format';

/**
 * Sibling editions of the same work («الطبعات»).
 *
 * Each edition is a real book row with its own URL, price, stock and gallery, so switching
 * is plain navigation — the back button, middle-click and search engines all behave. Sorted
 * cheapest first by the query, which makes this strip the price comparison itself.
 *
 * Renders nothing when there is no sibling (the common case), so a standalone book's page is
 * byte-for-byte what it was before.
 */
export default function WorkEditions({ editions = [], currentId, workTitle }) {
  const others = editions.filter((item) => item.id !== currentId);
  if (others.length < 1) return null;

  const cheapestId = others.find((item) => !isSoldOut(item))?.id ?? null;

  return (
    <section
      aria-labelledby="work-editions-title"
      className="mt-5 rounded-xl border border-line bg-white p-3"
    >
      <h2 id="work-editions-title" className="mb-2 flex items-center gap-2 text-sm font-bold text-ink">
        {workTitle ? <bdi dir="auto">{workTitle}</bdi> : 'الطبعات المتوفرة'}
        <span className="rounded-full bg-brand-pale px-2 py-0.5 text-xs font-bold text-brand">
          {editionLabel(editions.length)}
        </span>
      </h2>

      <ul className="flex snap-x snap-mandatory items-stretch gap-2 overflow-x-auto pb-1">
        {editions.map((item) => {
          const isCurrent = item.id === currentId;
          const soldOut = isSoldOut(item);
          return (
            <li key={item.id} className="shrink-0 snap-start">
              <Link
                to={`/book/${item.id}`}
                aria-current={isCurrent ? 'page' : undefined}
                className={`flex h-full w-36 flex-col gap-1.5 rounded-lg border p-2 text-center transition ${
                  isCurrent
                    ? 'border-brand bg-brand-pale/40 ring-1 ring-brand'
                    : 'border-line hover:border-brand/50 hover:bg-gray-50'
                }`}
              >
                <BookCover
                  src={item.cover_image}
                  alt={item.title_ar}
                  className="mx-auto aspect-2/3 w-20 overflow-hidden rounded border border-line/60"
                  imgClassName="h-full w-full object-cover"
                  sizes="80px"
                  soldOut={soldOut}
                />
                {/* Every line below reserves its height. Without that, a two-line publisher
                    or a missing page count makes one tile taller than its neighbours in the
                    strip and the row looks ragged. */}
                <span dir="auto" className="line-clamp-2 min-h-8 text-xs font-semibold text-ink">
                  {item.publisher_ar || item.edition_ar || 'طبعة'}
                </span>
                <span className="min-h-4 text-[11px] text-soft">
                  {item.pages ? (
                    <>
                      <bdi dir="ltr">{item.pages}</bdi> صفحة
                    </>
                  ) : (
                    <span aria-hidden="true">—</span>
                  )}
                </span>
                <span className="text-xs font-bold tabular-nums text-brand">{formatPrice(item.price)}</span>
                <span className="min-h-4 text-[11px]">
                  {isCurrent ? (
                    <span className="font-bold text-brand">● المعروضة</span>
                  ) : soldOut ? (
                    <span className="font-semibold text-soft">نفدت</span>
                  ) : item.id === cheapestId ? (
                    <span className="font-semibold text-green-700">الأرخص</span>
                  ) : (
                    <span className="text-soft">متوفر</span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
