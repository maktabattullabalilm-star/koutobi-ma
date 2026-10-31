/**
 * Data-fetch failures (backlog 31).
 *
 * The storefront must never invent or reuse another store's information. When a
 * read fails we throw one of these instead of returning `[]`, `null` or a
 * bundled default, so the UI can show a real error screen.
 */

export const FETCH_ERROR_MESSAGE = 'تعذّر تحميل المعلومات — تحقّق من الإنترنت ثم أعد تحميل الصفحة';

/**
 * `fetch`      – the request failed (network, server, RLS)
 * `offline`    – the browser reports no connection
 * `not_found`  – the row genuinely does not exist (404 UI, not an error)
 * `not_configured` – the store has not filled the required information yet
 */
export class DataError extends Error {
  constructor(kind = 'fetch', message) {
    super(message || (kind === 'not_configured' ? 'المتجر غير مُهيّأ بعد' : FETCH_ERROR_MESSAGE));
    this.name = 'DataError';
    this.kind = kind;
  }
}

export function isDataError(error) {
  return error instanceof DataError;
}

/** Wrap a supabase error (or any thrown value) as a fetch failure. */
export function asFetchError(error) {
  if (isDataError(error)) return error;
  return new DataError('fetch', FETCH_ERROR_MESSAGE);
}

/** True when the value is a real fetch failure (not "not found/not configured"). */
export function isFetchFailure(error) {
  return error instanceof DataError && (error.kind === 'fetch' || error.kind === 'offline');
}
