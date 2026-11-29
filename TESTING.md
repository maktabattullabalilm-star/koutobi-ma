# TESTING — hand-testing guide (for you, in your browser)

> **Rule: nothing gets deployed to Cloudflare until you explicitly approve it.**
> You test everything yourself locally first, using the steps below.

## Start the site locally

```bash
cd /home/ia/Projects/websites/koutobi-ma
npm run dev
```

Open in your browser: **http://localhost:5173**

(The local site talks to the live Supabase project, so what you see
and click is real data — no deploy needed.)

The `/api/*` endpoints work in `npm run dev` too — a dev-only Vite middleware
serves the Cloudflare Worker handlers, so cover uploads and cover upgrades can
be tested on **http://localhost:5173** without a deploy.

## Storefront checklist (shop like a customer)

- [ ] Homepage loads: hero, categories (with real counts, not 0), new releases, bestsellers, how-it-works
- [ ] Catalog (`/catalog`): all 5 books show with real covers and prices
- [ ] Search: type part of a title AND an author's name — both filter
- [ ] Header search: typing the first letter shows the top 3 books with cover, title, author and
      price; arrow keys + Enter, or a click, opens the book page; «عرض كل النتائج» opens `/catalog?q=`
- [ ] Header search: a query with no match says «لا توجد نتائج مطابقة»; the same suggestions work
      inside the mobile drawer and the drawer closes after choosing a book
- [ ] Category chips filter the grid; sorting changes the order
- [ ] A book assigned to several categories appears under each of them; its card shows the primary category and its page lists them all
- [ ] Book page: open a book — cover, price, discount, description, specs table, related books
- [ ] A zero-stock book shows غير متوفر and its buttons are disabled (no qty-0 orders)
- [ ] Add to cart → cart badge count goes up → `/cart` shows the item
- [ ] Change quantity, remove item — totals update
- [ ] Checkout: fill **TEST-DATA ONLY** (see below) → confirm → thank-you page shows order number
- [ ] WhatsApp buttons point to **+212 624-182004**; footer tel: link dials the same number
- [ ] A book without a cover shows a placeholder block, never a broken-image icon
- [ ] Image traffic: DevTools → Network, phone width (~400px) downloads a `…-400.webp` cover and desktop (~1440px) a `…-1200.webp`; the original `.jpg` no longer downloads
- [ ] A book whose cover was never upgraded still shows its image (falls back to the original, no broken icon)

## Responsive audit (backlog 06)

Executed against the local dev site with a phone-sized Chrome window at
**360 / 768 / 1024 / 1440px**. The live database was used for content; the
store identity row was supplied by a local mock proxy so the storefront could
render without changing the client's data.

Screenshots: [`docs/audits/06/`](docs/audits/06/) — Home at 360/768/1440,
Catalog at 360, BookDetail at 768, Checkout at 360.

| Screen | 360 | 768 | 1024 | 1440 |
| --- | --- | --- | --- | --- |
| Home (+ hero) | ✅ | ✅ | ✅ | ✅ |
| Catalog (+ chips, pagination) | ✅ | ✅ | ✅ | ✅ |
| BookDetail (+ gallery) | ✅ | ✅ | ✅ | ✅ |
| Cart | ✅ | ✅ | ✅ | ✅ |
| Checkout (+ summary) | ✅ | ✅ | ✅ | ✅ |
| ThankYou | ✅ | ✅ | ✅ | ✅ |
| AdminLogin / Setup / Reset | ✅ | ✅ | ✅ | ✅ |

Checked on each screen:

- [x] No horizontal scroll: `document.documentElement.scrollWidth === clientWidth`.
- [x] Buttons, inputs, selects and icon controls are ≥ 44px high (and ≥ 44px
      wide for icon-only controls) below `lg`. Inline text links inside
      paragraphs/cards are intentionally exempt.
- [x] Inputs are 16px on phones (no iOS zoom-on-focus) and 14px from `sm` up.
- [x] Sticky header/cart badge stay above page content; the WhatsApp bubble is
      hidden on `/checkout` and `/thank-you` so it cannot cover the confirm CTA.
- [x] RTL layout, breadcrumbs and mixed LTR values (phone, prices, ISBN) read
      correctly at every width.

Fixes made during the audit:

- Desktop category dropdowns no longer widen the page at 1024px (the full nav
  now appears from `xl`; tablet widths use the hamburger drawer).
- Settings tabs wrap instead of being clipped to a fixed 32px row.
- Announcement close button, search clear, cart remove, pagination and social
  icons have 44px touch targets.
- BookForm section tabs are 44px tall and remain horizontally scrollable.

Admin pages behind sign-in (Dashboard, BooksAdmin, BookForm, OrdersAdmin):
the table/card switch and touch sizes were verified in the code review
(`md:hidden` cards for Books/Orders), but need a signed-in pass on the owner's
phone — they are included in the storefront/admin checklist above.

## Oversell check (stock truth)

- [ ] In admin, set a TEST book's stock to 1 → order 1 copy as a customer → stock becomes 0 and the book shows غير متوفر
- [ ] Try ordering it again → checkout refuses with نفدت كمية «…»
- [ ] Restore the stock afterwards

## Verify the order actually saved

Supabase Dashboard → your project → **Table Editor** → `orders`:
your TEST order row must be there, with its items in `order_items`.

## Admin checklist (`/admin`)

- [ ] Login with your admin account lands in the dashboard (stats visible)
- [ ] Dashboard → «يحتاج انتباهك» shows grouped cards, at most three items each, and «عرض الكل» opens a paginated dialog with the rest
- [ ] «أحدث الطلبات» shows three rows and «عرض الكل» opens a paginated dialog
- [ ] Books / Orders / Stock / Covers admin lists show pagination and fetch only one page from Supabase (Network tab)
- [ ] Product cards show a WhatsApp icon with the exact book title; sold-out books offer «اسأل عن توفره»
- [ ] Refreshing `/thank-you` keeps the order number; opening it with no recent order shows a neutral message
- [ ] `/pages/unknown-slug` shows the 404 page and returns HTTP 404; `/book/unknown-id` still renders a normal page (no false 404 during DB errors)
- [ ] Admin → «الاستخدام» shows the Cloudflare section (Worker/R2 numbers, quota bars, cost estimate) and the Supabase section (service requests, DB/Storage/disk, user and record counts); each refreshes independently, and missing tokens show setup instructions instead of errors
- [ ] Orders board shows the TEST order → change its status → confirm it sticks after reload
- [ ] Admin → «الطبعات» lists suggested groups → tick the members of one → «ربط» → open one of those books in the storefront and confirm the «الطبعات المتوفرة» strip shows the others
- [ ] DevTools Network on a fresh `/catalog` load: **zero** requests to `*.supabase.co`; every catalogue read goes to `/api/catalog/*`
- [ ] Cloudflare dashboard after deploy: Worker request count rises, Supabase egress drops sharply (compare over 24 h)
- [ ] Search and category filters still work, and are NOT served from the cached full list (they take the direct path)
- [ ] Stop/rename the Worker proxy URL in dev: the storefront falls back to the direct Supabase read rather than showing an empty catalogue
- [ ] Category chips show book counts (served by `category_book_counts()`), and the «الكل» count still matches the catalogue size
- [ ] A price or stock edit is visible in the storefront within 60 s (edge TTL), and an admin content save is visible immediately
- [ ] DevTools Network: navigate home → catalog → book → home as an SPA (link clicks, not reloads) — `app_settings`, `storefront_content`, `store_pages`, `categories` and `bundle_offers` are requested **once**, not again on each navigation; only `books` re-fetches
- [ ] Admin → «محتوى المتجر»: save a section → return to the storefront → the change appears immediately (proves the cache is invalidated on save, not merely expired)
- [ ] Admin → الإعدادات: change books-per-row → go to the catalogue → the new grid applies without a hard reload
- [ ] Admin → التصنيفات: add or rename a category → the storefront catalogue chips reflect it
- [ ] Book page issues one `app_settings?key=in.(…)` request, not two separate settings queries
- [ ] Catalogue: a row containing one very long title and one short title — every card in that row has the same cover height, price baseline and button row; sold-out and in-stock cards are the same height
- [ ] Home: the six category tiles are equal height even with a long name like «السيرة والشمائل المحمدية»
- [ ] Home: feature tiles and testimonial cards are equal height across a row
- [ ] Book page edition strip: all tiles are equal height whether the status is «المعروضة» / «الأرخص» / «نفدت» / «متوفر», and when a tile has no page count
- [ ] Catalogue chips: the count never drops to its own line
- [ ] Admin → «الطبعات» is paged 20 groups per page with a counter; the last page steps back automatically after linking its only group
- [ ] Each member row shows the book title, publisher, author, price, pages, size, binding and edition — enough to judge without opening the panel
- [ ] Clicking (i) opens the full-record panel (title, subtitle, author, publisher, edition, size, binding, paper, pages, ISBN, categories, old price, stock, description opening) plus «عرض في المتجر» and «تعديل», with no network request; hovering a row does nothing
- [ ] Opening Admin → «الطبعات» downloads one page of groups only (Network tab: one `admin_suggest_work_groups` call, no full `books` select)
- [ ] In the book form, the editions picker searches 20 books per page instead of loading the whole catalogue
- [ ] Switch editions from the strip → the URL, price, stock and gallery change, and the back button returns to the previous edition
- [ ] Catalogue cards for a linked book show the «N طبعات» badge; the Network tab shows no extra request per card
- [ ] A book with no linked editions renders exactly as before (no strip, no badge, no extra request)
- [ ] In the book form, «الطبعات» → unlink editions until one remains → the strip disappears in the storefront and the work row is gone from Admin → «الطبعات»
- [ ] Edit a book → «تصنيفات إضافية» → tick a second category → save → the book appears under both categories in the storefront, with the primary on its card
- [ ] In that same form set عدد الصفحات to a large value (e.g. 500000) → save → reload → it persists
- [ ] Books table lists the 5 books → edit one (change something small) → check it on the storefront
- [ ] Upload a cover image on a book → save → check the new image on the storefront
      (uploads go to your R2 bucket — verify in Cloudflare Dashboard → R2 → `koutobi-ma`;
      a fresh cover writes 4 objects: the original plus `-400/-800/-1200.webp`)
- [ ] Admin → ترقية الأغلفة → «ترقية كل الأغلفة» upgrades old covers; running it again is a no-op
- [ ] Covers narrower than 400px show «صغيرة» with their pixel width — that is correct (nothing to shrink), not an error
- [ ] «ترقية كل الأغلفة» walks the whole catalogue (progress reaches the total book count), not just the visible page
- [ ] Settings page: change password works (log out, log back in with the new password)
- [ ] Login → نسيت كلمة المرور؟ → email → click the email link → set a new password → log in
- [ ] Log in with a non-admin account → dead-end screen now has a working تسجيل الخروج button
      (then delete that test account in Supabase Dashboard → Authentication → Users)

## التصنيفات والخيارات (`/admin/catalog` — librarian flows)

- [ ] Add a category `TEST-تصنيف` → appears last, no numbers asked → move it up with ↑ → order sticks after reload → delete it (unused → plain confirm)
- [ ] Rename a category that books use → confirmation names the book count → books show the new name in the storefront filter
- [ ] Try deleting a category that books use → forced to pick a replacement → books move, category gone, nothing orphaned
- [ ] Add an attribute value → reorder with ↑↓ → rename a used one → books update
- [ ] Delete the `TEST-تصنيف` afterwards so the store stays clean

## Two-factor login (admin → الإعدادات → التحقق بخطوتين)

- [ ] Dashboard shows the amber attention item linking to settings when 2FA is off
- [ ] الإعدادات → تفعيل → QR appears → scan with Google Authenticator → enter code → success
- [ ] Log out → log in with password → code screen appears → correct code enters,
      wrong code shows an error
- [ ] الإعدادات → إلغاء التفعيل → next login is password-only again
- [ ] Recovery (if you lose your phone): Supabase Dashboard → Authentication →
      Users → your user → delete the MFA factor, then log in password-only

## Worker API routes locally (for me / advanced)

`npm run dev` serves all six `/api/*` routes on port 5173 through the same
handlers the deployed Worker uses:

```bash
curl -X POST localhost:5173/api/upload-image \
  -H 'Content-Type: application/json' -d '{}'   # → 401 without admin JWT
```

Happy-path API tests need a real admin session — use the browser flow above.
Server-side values come from `.env` / `.env.local` (never `VITE_*`); the dev
shim talks to the live Supabase project and R2 bucket.

## Test-data rules (keep the store clean)

- Always use obvious fake data: name `TEST-…`, phone `0600000000`,
  address `TEST address …`.
- After each session, delete test orders: paste
  `scripts/cleanup-test-data.sql` into Supabase → SQL Editor → Run.
  (`order_items` disappear automatically.)
- Test covers: upload with filenames starting `test-`, then delete them
  from the R2 dashboard (or ask me and I'll remove them).
- Test auth accounts: delete in Supabase Dashboard → Authentication → Users.
  (SQL cannot delete auth users.)
- Never test with the real admin account's password anywhere except login,
  and never re-use the burned one-time setup link.

## After everything passes

Tell me it's good — only then do I deploy to Cloudflare on your explicit
approval with `scripts/ship.sh <slug>` (verify + build + Worker deploy + git
push), or `npm run cf:deploy` for the base Worker.

---
*Note for developers: an automated vitest suite also exists
(`npm test`, 337 tests across 51 files, mocked Supabase;
`npm run test:coverage` enforces the ratchet floor in `vite.config.js`).
It guards pure helpers, validators, admin domain modules, route guards,
and the checkout validation flow — but never replaces the hand-testing above.
Live RPC checks (`create_order` pricing/stock/phone/rate-limit, hardened
`decrement_stock`) were verified directly against the project DB on 2026-09-22.*

*CI: GitHub Actions (`.github/workflows/ci.yml`) runs `npm run verify`
(no-secrets, version, `format:check`, lint, typecheck, tests + coverage) and
`npm run build` on every push to `main` and every pull request — a red gate
blocks the change. The test scripts pin `NODE_ENV=test`, so an ambient
`NODE_ENV=production` in your shell can no longer force React's production
build and break the suite.*
