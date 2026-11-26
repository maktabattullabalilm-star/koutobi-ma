import { useEffect, useMemo, useRef, useState } from 'react';
import { getBookSearchIndex } from '../lib/api';
import { searchBooks } from '../lib/search';

/** First keystroke already shows suggestions, no Enter needed. */
export const MIN_QUERY_LENGTH = 1;
export const MAX_SUGGESTIONS = 3;
const DEBOUNCE_MS = 120;

/**
 * Top book matches for the live header search (backlog 32).
 *
 * The catalogue index is fetched lazily on the first keystroke and cached in
 * `api.js`, so only that first query waits ~120ms; afterwards ranking is local
 * and instant. A failed index read is reported instead of pretending there are
 * no matches.
 */
export default function useBookSearchSuggestions(query) {
  const term = String(query || '').trim();
  const [index, setIndex] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const requestRef = useRef(0);

  useEffect(() => {
    if (term.length < MIN_QUERY_LENGTH || index) {
      setLoading(false);
      return;
    }

    let active = true;
    const request = ++requestRef.current;
    setLoading(true);
    setError('');

    const timer = setTimeout(() => {
      getBookSearchIndex()
        .then((books) => {
          if (!active) return;
          setIndex(books);
          setLoading(false);
        })
        .catch(() => {
          if (!active || request !== requestRef.current) return;
          setError('تعذّر البحث الآن — اضغط Enter لعرض كل النتائج.');
          setLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, index]);

  const items = useMemo(() => {
    if (!term || !index) return [];
    return searchBooks(index, term).slice(0, MAX_SUGGESTIONS);
  }, [term, index]);

  return {
    items,
    loading: loading && !index,
    error,
    ready: index != null,
  };
}
