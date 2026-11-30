/**
 * Author and publisher hub pages.
 *
 * Books store their author / publisher as text (`author_ar`, `publisher_ar`), and the
 * canonical `authors` / `publishers` directory tables hold the same names for the book
 * form. The hub URL carries the display name itself (encoded), so a link from a book
 * always resolves to the exact books that share that value — no extra id to keep in sync.
 */

/** Kinds that have a hub page, keyed exactly as used in routes and the RPC result. */
export const DIRECTORY_KINDS = {
  author: { label: 'المؤلف', table: 'authors', field: 'author_ar', plural: 'المؤلفون' },
  publisher: { label: 'الناشر', table: 'publishers', field: 'publisher_ar', plural: 'الناشرون' },
};

export function isDirectoryKind(kind) {
  return Object.hasOwn(DIRECTORY_KINDS, kind);
}

/** URL path for one author/publisher hub, e.g. `/author/ابن%20قيم%20الجوزية`. */
export function directoryPath(kind, name) {
  const clean = String(name || '').trim();
  if (!clean) return kind === 'publisher' ? '/publisher' : '/author';
  return `/${kind}/${encodeURIComponent(clean)}`;
}

export const authorPath = (name) => directoryPath('author', name);
export const publisherPath = (name) => directoryPath('publisher', name);
