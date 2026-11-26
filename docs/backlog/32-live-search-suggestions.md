# 32. Live search suggestions in the header

- **Status:** done (release `1.3.4`)
- **Size:** S
- **Depends on:** 06 (touch targets), 31 (storefront data gate)

## Goal

Typing the first letter of a query shows the best matching books in a small
dropdown under the header search box, so a visitor can open the right book
without submitting the form or visiting the catalog results page.

## Spec / acceptance criteria

- [x] Suggestions appear on the first typed letter (no Enter, no search button).
- [x] At most **3 books**, ranked by the existing Arabic-aware scorer (title,
      author, category, publisher, ISBN, description).
- [x] Each row shows cover, title, author (or category) and price.
- [x] Clicking a row opens `/book/:id` directly and closes the dropdown.
- [x] Keyboard: `↓`/`↑` highlight, `Enter` opens, `Esc` closes; outside click
      also closes.
- [x] «عرض كل النتائج» and a plain Enter open `/catalog?q=…`.
- [x] No match → «لا توجد نتائج مطابقة»; index failure → an explicit message,
      never a silent empty list.
- [x] Works in the desktop header and the mobile drawer (drawer closes after a
      book is chosen).
- [x] The catalog page keeps its live grid filtering; no duplicate dropdown
      there.

## What changed

- `src/lib/api.js` → `getBookSearchIndex()`: one slim read of active books
  (id, title, author, category, publisher, ISBN, cover, prices, stock, date),
  cached for 5 minutes and fetched lazily on the first keystroke. No schema
  change.
- `src/hooks/useBookSearchSuggestions.js`: 120ms debounce on the initial index
  load, stale-response guard, top-3 slice via `searchBooks`.
- `src/components/SearchAutocomplete.jsx`: combobox/listbox UI with ARIA
  attributes, cover rows, keyboard handling, outside-click close and
  «عرض كل النتائج».
- `src/components/SearchBox.jsx`: accepts `inputProps` so the wrapper can attach
  combobox semantics without duplicating the input.
- `src/components/Header.jsx`: both header search boxes use the autocomplete.

## Notes

- One catalogue read per session (96 books today, a few KB). If a library grows
  into thousands of books, replace the client index with a Postgres RPC over
  normalized columns; the UI contract stays the same.
- Suggestion ranking intentionally reuses `search.js`, so «الاسلام» still
  matches «الإسلام» and diacritics are ignored.
