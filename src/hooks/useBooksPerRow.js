import { DEFAULT_BOOKS_PER_ROW } from '../lib/siteSettings';
import { useOptionalStoreIdentity } from './useStoreIdentity';

/**
 * Grid width for the book lists. Read once by `StoreIdentityProvider`; the
 * default 4 is a layout constant, not store information.
 */
export function useBooksPerRow() {
  return useOptionalStoreIdentity()?.booksPerRow ?? DEFAULT_BOOKS_PER_ROW;
}
