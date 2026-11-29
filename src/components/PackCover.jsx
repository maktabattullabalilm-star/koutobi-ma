import BookCover from './BookCover';
import { useEffect, useState } from 'react';

/**
 * Stack slots. The anchor (`start-1/2 top-[6%]`) is static for every book, so
 * the 1s ticker only animates composited translate/rotate/scale/opacity — the
 * old start/end/top insets forced layout on every tick.
 * Percent translates are relative to the cover itself (~86% of the container
 * width/height), hence the bigger numbers than the old container insets.
 * `ltr:` mirrors the two tilted sides; the storefront is RTL.
 */
const SLOTS = {
  center: 'z-20 -translate-x-1/2 rotate-0 opacity-100',
  startWide: 'z-10 translate-x-[82%] ltr:-translate-x-[82%] translate-y-[7%] -rotate-[11deg] opacity-100',
  endWide: 'z-10 translate-x-[17%] ltr:-translate-x-[17%] translate-y-[7%] rotate-[11deg] opacity-100',
  startNarrow: 'z-10 translate-x-[72%] ltr:-translate-x-[72%] translate-y-[3.5%] -rotate-[8deg] opacity-100',
  endNarrow: 'z-20 translate-x-[28%] ltr:-translate-x-[28%] translate-y-[3.5%] rotate-[8deg] opacity-100',
  hidden: '-translate-x-1/2 translate-y-[4.7%] scale-75 opacity-0',
};

export default function PackCover({
  pack,
  alt,
  className = '',
  eager = false,
  fetchPriority,
  sizes,
  coverSizes,
}) {
  const books = pack.books || [];
  const total = books.length;
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (total < 2) return undefined;
    const timer = window.setInterval(() => setActive((current) => (current + 1) % total), 1000);
    return () => window.clearInterval(timer);
  }, [total]);

  if (!books.length) {
    return (
      <BookCover
        src={pack.cover_image}
        alt={alt}
        className={className}
        eager={eager}
        fetchPriority={fetchPriority}
        sizes={coverSizes}
        imgClassName="h-full w-full object-cover"
      />
    );
  }

  return (
    <div className={`relative h-full w-full overflow-hidden bg-[#f6f3ed] ${className}`} aria-label={alt}>
      {books.map((item, index) => {
        const slot = (index - active + total) % total;
        const layout =
          total === 1
            ? SLOTS.center
            : total === 2
              ? slot === 0
                ? SLOTS.startNarrow
                : SLOTS.endNarrow
              : slot === 0
                ? SLOTS.startWide
                : slot === 1
                  ? SLOTS.center
                  : slot === 2
                    ? SLOTS.endWide
                    : SLOTS.hidden;
        return (
          <div
            key={item.book_id || index}
            className={`absolute start-1/2 top-[6%] aspect-[17/24] h-[86%] overflow-hidden rounded-sm border border-black/15 bg-white shadow-[0_5px_14px_rgba(0,0,0,.24)] transition-[translate,rotate,scale,opacity] duration-500 ease-in-out motion-reduce:transition-none ${layout}`}
          >
            <BookCover
              src={item.books?.cover_image}
              alt=""
              eager={eager && index === 0}
              fetchPriority={index === 0 ? fetchPriority : undefined}
              sizes={sizes}
              className="h-full w-full"
              imgClassName="h-full w-full object-contain"
            />
          </div>
        );
      })}
      {total > 3 && (
        <span
          className="absolute bottom-[7%] start-[7%] z-30 grid size-8 place-items-center rounded-full bg-ink text-xs font-bold text-white shadow-md"
          dir="ltr"
        >
          +{total - 3}
        </span>
      )}
    </div>
  );
}
