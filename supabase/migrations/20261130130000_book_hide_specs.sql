-- Per-book switch to hide the «بيانات الطبعة» card on the public product page.
--
-- The specs card (المؤلف، الناشر، الصفحات، المقاس…) is useful for a fully described
-- edition, but noise for others (e.g. a small booklet with only a few filled fields).
-- This switch is per row and defaults to false, so every existing book keeps showing
-- the card exactly as before.
--
-- Additive only: `books` uses column-level grants (see
-- 20260927230000_audited_inventory_management.sql), so a new column is NOT writable by
-- an admin until it is granted here — without these grants the toggle would silently
-- affect zero rows.

alter table public.books add column if not exists hide_specs boolean not null default false;

-- `books` has column-level grants. The storefront reads the book page with `select *`
-- as anon, which needs SELECT on every column — a new column without this grant would
-- break the public book page with a permission error.
grant select (hide_specs) on public.books to anon, authenticated;
grant update (hide_specs) on public.books to authenticated;
grant insert (hide_specs) on public.books to authenticated;
