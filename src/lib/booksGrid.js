import { parseBooksPerRow } from './siteSettings';

/**
 * Full class strings (not interpolated) so Tailwind keeps every variant in the
 * production build. Phones stay at 2 columns; tablet/laptop scale up.
 */
const GRID_CLASSES = {
  4: 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4',
  6: 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6',
  8: 'grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8',
};

export function booksGridClass(value) {
  return GRID_CLASSES[parseBooksPerRow(value)];
}

/**
 * `sizes` for a cover inside this grid, matching GRID_CLASSES exactly.
 * Getting this wrong makes the browser fetch the next variant up: a 6-column
 * card is ~15 vw but the old shared `25vw` claimed 25 vw and pulled the 800w
 * file instead of 400w (~2-3x the bytes) on every card.
 * Breakpoints mirror GRID_CLASSES: phone 2, sm 3-4, lg 4-6, xl 6-8.
 */
const GRID_SIZES = {
  4: '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw',
  6: '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, 16vw',
  8: '(max-width: 640px) 50vw, (max-width: 1024px) 25vw, (max-width: 1280px) 17vw, 12vw',
};

/** Default grid (4) sizes, for places that do not know the setting. */
export const DEFAULT_GRID_SIZES = GRID_SIZES[4];

export function booksGridSizes(value) {
  return GRID_SIZES[parseBooksPerRow(value)];
}
