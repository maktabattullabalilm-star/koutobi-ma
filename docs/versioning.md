# Versioning policy

Single source of truth: [`src/lib/version.js`](../src/lib/version.js) → `APP_VERSION`.
`package.json` → `version` must always hold the **same** string. A test and
`npm run check:version` fail the build if they drift.

The version is shown to customers in the site footer and to the owner in the
admin sidebar (`vX.Y.Z`), so the release running on Cloudflare is always
identifiable without opening the dashboard.

## Format

```
MAJOR . MINOR . PATCH
  1   .   1   .   0
```

## Rules

| Change | Bump | Example |
| --- | --- | --- |
| Any shipped fix, feature, or new admin section (default) | `PATCH` + 1 | `1.3.1` → `1.3.2` |
| A release explicitly designated as a milestone | `MINOR` + 1, `PATCH` → 0 | `1.3.4` → `1.4.0` |
| Redesign, breaking change, or hand-over | `MAJOR` + 1, `MINOR` and `PATCH` → 0 | `1.4.2` → `2.0.0` |

**Bumping a number resets every number to its right to `0`.** Never bump more
than one position per change.

### What counts as what

- **PATCH — the default for everything we ship.** Bug fixes, CSP/header/ops
  tweaks, copy and translation changes, a new field or button on an existing
  screen, **a new admin section**, a new storefront flow (offers, bundles,
  stock), a new integration, SEO work, responsiveness and performance work,
  dependency and security patches. A feature being large or new to the user
  does **not** make it MINOR.
- **MINOR — a designated milestone only.** A release that the owner and the
  developer agree in advance to name as a milestone (for example a whole new
  sales channel or a new client product line). The size of the change is not
  the criterion; the prior agreement is. Never use MINOR because a batch “feels
  big”.
- **MAJOR — a break in continuity.** A visual redesign, a breaking data or URL
  change that clients must act on, a new product surface, or a hand-over to the
  owner. Announce it; do not use MAJOR for routine work.

**If a change is hard to classify, it is a PATCH.** Most releases stay on the
same MINOR line for a long time; that is expected and correct.

## When to bump

Bump **once per batch of changes that is deployed**, not once per commit. Bump
in the same commit that introduces the change, before `npm run cf:deploy`.

`npm run cf:deploy` runs `npm run verify` before building, so a failing gate
(secrets, version, format, lint, typecheck, tests/coverage) blocks the deploy.
CI runs the same `verify` on every push and pull request.

## Check the current version

`npm run site:version` (or `scripts/site-version.sh`) prints the version the
live site is serving, the version in this checkout, and the last recorded
deploy — so you can see at a glance whether the site, the repo and your working
copy agree. It uses the active client (the `.env.local` link set by
`use-client.sh`); pass a slug to inspect another one. `--no-live` works offline,
and `--url` overrides the site URL. It exits non-zero if the live and source
versions disagree.

## Checklist

1. Pick the position: PATCH by default; MINOR only when a milestone was agreed
   in advance; MAJOR for a redesign, breaking change or hand-over.
2. Increment it by `1` and set everything to its right to `0`.
3. Update **both** files to the same string:
   - `src/lib/version.js` → `APP_VERSION`
   - `package.json` → `version`
4. Run `npm run verify` (`check:version` fails on any mismatch or bad format).
5. Deploy. Confirm the footer/admin sidebar shows the new `vX.Y.Z` on
   https://koutobi-ma.maktabattullabalilm.workers.dev/.
6. If a `build-id` was needed to prove the deploy landed, remember the PWA
   precaches the shell: a stale service worker can mask a release, so check the
   visible version, not just the deploy log.

## Changelog in the admin console

`src/lib/changelog.js` holds one entry per deployed version (newest first).
It powers **لوحة التحكم → سجل التغييرات** (`/admin/changelog`), which only
signed-in admins can open. Add the new release's entry there in the same commit
as the version bump — `changelog.test.js` fails if `APP_VERSION` has no entry.

## History

| Version | Date | Summary |
| --- | --- | --- |
| `1.4.1` | 2026-11-28 | Combined admin Usage page: Cloudflare + Supabase sections, scoped Management API token, admin-checked database snapshot RPC, quota bars and labelled cost estimates |
| `1.4.0` | 2026-11-27 | Linked editions («الطبعات»): `book_works` + `books.work_id` group the existing rows that are the same work from different publishers; a compact switcher above the price on the book page, a «N طبعات» card badge backed by the additive `work_edition_counts()` RPC, a «الطبعات» section in the book form, and a suggested-groups admin page that links a whole group at once. Each edition keeps its own URL, price, stock and gallery; un-migrated databases degrade to no badge/no strip instead of breaking the catalogue |
| `1.3.9` | 2026-11-28 | Admin «استهلاك Cloudflare» section: 30-day Worker/R2 analytics from a read-only token, cost estimate, quota alerts, and edge caching |
| `1.3.8` | 2026-11-27 | Storefront payload and render optimizations: card-only book columns, gallery images fetched on the detail page only, cached categories/bundles, grid-aware `sizes`, memoized Arabic search tokens, debounced catalog URL writes, and duplicate-fetch fixes |
| `1.3.7` | 2026-11-27 | Admin attention zone regrouped into four compact cards and recent orders into a three-row preview, both with paginated dialogs; books/orders/stock/cover lists now fetch one server-side page instead of the whole table; storefront critical JS cut by ~90 kB gzip, shell renders during identity load, product-aware WhatsApp enquiries, real 404s, durable receipt |
| `1.3.6` | 2026-11-26 | Responsive cover variants: uploads write 400/800/1200 WebP next to the original and the storefront picks one via `srcSet` (with a plain-`src` fallback for covers not yet upgraded), plus an admin «ترقية الأغلفة» backfill, variant-aware deletion and orphan sweep |
| `1.3.5` | 2026-11-26 | Multi-category books (`books.categories text[]`): a book can belong to several categories at once, with the existing `category` kept as the primary; array-aware catalog filters/counts, an `admin_replace_book_category` RPC for rename/reassign, and the page-count limit raised to 1,000,000 |
| `1.3.4` | 2026-10-31 | Live header search suggestions: top 3 books as you type (cached catalogue index, Arabic-aware ranking), click/Enter opens the book, arrow-key navigation, «عرض كل النتائج» |
| `1.3.3` | 2026-10-31 | Responsive pass: 44px touch targets, 16px mobile inputs, no 1024px nav overflow, WhatsApp float hidden on checkout/thank-you, no horizontal scroll at 360/768/1024/1440 |
| `1.3.2` | 2026-10-31 | Per-library store identity edited in Admin → Settings (name, logo, SEO, icons, legal details), database-driven title/OG/manifest/robots/sitemap at the edge, explicit no-fallback load error, canonical `/pages/<slug>` URLs |
| `1.3.1` | 2026-10-30 | Remove the duplicate clear «×» in search fields; footer «التصنيفات» lists main categories only |
| `1.3.0` | 2026-10-30 | Admin-only «سجل التغييرات» page: every release grouped by version with date, type, notes and the current version highlighted |
| `1.2.2` | 2026-10-30 | Arabic-aware storefront search (normalization, multi-word AND, metadata fields, relevance ranking), packs in results, and a catalog search field |
| `1.2.1` | 2026-10-29 | RTL form direction across the app; horizontal scroll controls for the admin books table |
| `1.2.0` | 2026-10-29 | Admin-managed homepage hero slides with per-slide colour and up to nine books |
| `1.1.12` | 2026-10-27 | Remove the legacy PWA service worker from returning browsers |
| `1.1.11` | 2026-10-27 | Show الباقات everywhere: dedicated page, homepage, catalog filter and categories |
| `1.1.10` | 2026-10-27 | Admin-managed customer reviews; online-only storefront |
| `1.1.8` | 2026-10-26 | Admin setting for books per row (4/6/8) on desktop grids; phones/tablets scale proportionally (2/3–4 columns); most-recent row follows the setting |
| `1.1.7` | 2026-10-26 | «كيف أطلب؟» scrolls to the how-it-works section on every click, not just the first one |
| `1.1.6` | 2026-10-25 | CI on GitHub Actions (`verify` + `build` on push/PR); `verify` now enforces `format:check` and coverage and the test scripts pin `NODE_ENV=test`; Prettier pass over the admin/storefront components; `cf:deploy` runs `verify` first |
| `1.1.5` | 2026-10-25 | Unlimited-depth sub-categories (with drag-and-drop reparenting + save confirmation) across admin, catalog, header hover menus and footer; home category grid capped at two rows; per-type hide switches for the edition specs shown on the public book page |
| `1.1.4` | 2026-10-24 | Telegram uses the paper-plane glyph instead of the “TE” fallback; social icons are full-width pills that stay on one row |
| `1.1.3` | 2026-10-24 | Footer contact e-mail uses a proper mail icon; remove the public `/admin` entry points (header button, mobile drawer, footer link) |
| `1.1.2` | 2026-10-24 | Editable contact e-mail in Admin → محتوى المتجر → روابط مواقع التواصل; footer reads it from content |
| `1.1.1` | 2026-10-20 | Fix admin image uploads: CSP `img-src blob:`, CSP-independent decoding, fresh PWA shell per build |
| `1.1.0` | — | Baseline introduced with the version display |
