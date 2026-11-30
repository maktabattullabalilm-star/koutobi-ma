import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getBook,
  getBooks,
  getBundles,
  getCategories,
  getDirectoryProfile,
  getWorkEditionCounts,
  getWorkEditions,
} from '../lib/api';

/**
 * Shared storefront data hooks (backlog 21). One loading/error shape
 * everywhere — replaces the per-page useEffect+useState+Promise.all copies.
 */

function useAsync(fetchFn, args, { enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // `key` is the serialized args: the effect re-fetches only when the request
  // VALUE changes, while the callback always reads the latest args via ref.
  const key = JSON.stringify(args);
  const argsRef = useRef(args);
  argsRef.current = args;
  // Request id guard: without it, a slow first request resolving after a newer
  // one overwrites the newer result (wrong category shown under the heading).
  const requestId = useRef(0);

  const reload = useCallback(() => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    fetchFn(...argsRef.current)
      .then((d) => {
        if (id === requestId.current) setData(d);
      })
      .catch((e) => {
        if (id === requestId.current) setError(e?.message || 'تعذّر تحميل البيانات');
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
  }, [fetchFn]);

  useEffect(() => {
    if (!enabled) return;
    reload();
  }, [reload, key, enabled]);

  return { data, error, loading, reload };
}

export function useBooks({ category, categories, q, author, publisher, enabled = true } = {}) {
  const { data, error, loading, reload } = useAsync(
    getBooks,
    [{ category, categories, q, author, publisher }],
    { enabled }
  );
  return { books: data || [], error, loading, reload };
}

/** Intro blurb for an author/publisher hub. Never an error — null when absent. */
export function useDirectoryProfile(kind, name) {
  const { data, loading } = useAsync(getDirectoryProfile, [kind, name], { enabled: Boolean(name) });
  return { profile: data || null, loading };
}

export function useBook(id) {
  const { data, error, loading, reload } = useAsync(getBook, [id]);
  return { book: data, error, loading, reload };
}

export function useBundles() {
  const { data, error, loading, reload } = useAsync(getBundles, []);
  return { bundles: data || [], error, loading, reload };
}

export function useCategories() {
  const { data, error, loading, reload } = useAsync(getCategories, []);
  return { categories: data || [], error, loading, reload };
}

/** Sibling editions of a work. `enabled` off for a book with no work → no request at all. */
export function useWorkEditions(workId) {
  const { data, error, loading } = useAsync(getWorkEditions, [workId], {
    enabled: Boolean(workId),
  });
  return { editions: data || [], error, loading };
}

/** Map<work_id, count> for the catalogue badge. Never throws — {} when un-migrated. */
export function useWorkEditionCounts() {
  const { data } = useAsync(getWorkEditionCounts, []);
  return data || {};
}
