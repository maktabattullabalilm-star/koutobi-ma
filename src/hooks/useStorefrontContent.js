import { useOptionalStoreIdentity } from './useStoreIdentity';

/**
 * Storefront copy sections from the boot-time identity read.
 * Returns null while loading/after a failure — callers must not invent copy.
 */
export function useStorefrontContent() {
  return useOptionalStoreIdentity()?.sections || null;
}
