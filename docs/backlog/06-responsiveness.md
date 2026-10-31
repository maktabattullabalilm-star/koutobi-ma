# 6. Full responsiveness pass (mobile + all devices)

- **Status:** done (release `1.3.3`)
- **Size:** M
- **Depends on:** — (historical image/stock work is done)

## Goal

Verified usable layout at **360 / 768 / 1024 / 1440px** on storefront and
admin: no horizontal scroll, tappable controls, readable tables.

## Spec / acceptance criteria

- [x] Audit checklist executed per breakpoint with real screenshots
  (added to `TESTING.md` when done):
  Home, Catalog, BookDetail (+ gallery), Cart, Checkout, ThankYou,
  AdminLogin/Setup, Dashboard, BooksAdmin, BookForm, OrdersAdmin.
- [x] Touch targets ≥ 44px on all interactive elements (mobile).
- [x] Admin tables (BooksAdmin, OrdersAdmin) collapse to **cards** below
  `md` — these are the worst offenders today.
- [x] Sticky mobile affordances verified: header, cart badge, WhatsApp
  float (no overlap with checkout CTA).
- [x] Forms usable with mobile keyboards (correct `inputmode`/`type`,
  no zoom-on-focus iOS issues — min 16px font on inputs).
- [x] RTL verified at every breakpoint (no mirrored-layout regressions).

## What changed

- `src/index.css`: mobile 44px control rule, 16px `input` utility, anchor
  scroll padding, and the responsive audit notes.
- `src/components/ui/input.tsx` / `select.tsx`: 44px high on phones, 16px text,
  compact again from `md`.
- `SearchBox`: 16px input + 44px clear button.
- `Header`: cart link 44px; full desktop nav moved to `xl` so category
  dropdowns can no longer widen the page at 1024px; tablet/mobile use the
  drawer.
- `AnnouncementBar`: 44px close target, text clears the close button.
- `WhatsAppFloat`: hidden on `/checkout` and `/thank-you` (the pages already
  expose WhatsApp actions, and the bubble covered the confirm CTA).
- `Cart`: 44px remove button. `Footer`/`StoreBrand`: 44px logo/social targets.
- `BookForm`: section tabs are 44px tall and scroll horizontally.
- `Settings`: tab list wraps instead of clipping to a fixed 32px row.
- `BooksAdmin` / `OrdersAdmin`: table below `md` is already replaced by cards;
  confirmed during the code review.

## Touches

- CSS/Tailwind only — **no schema changes**.
- Likely files: `BooksAdmin.jsx`, `OrdersAdmin.jsx`, `BookDetail.jsx`,
  `Checkout.jsx`, `Header.jsx`, `index.css` utilities.

## Notes

- Owner hand-tests on a real phone per `TESTING.md`; screenshots attached
  to the completion report.
- New UI shipped since this task was written is built responsive-first, so this
  pass is verification + fixes, not a rewrite.
