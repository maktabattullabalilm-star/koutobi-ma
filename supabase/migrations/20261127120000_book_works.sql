-- Linked editions («الطبعات»).
--
-- A classical work is usually printed by several publishers: each edition has its own
-- تحقيق، عدد صفحات، سعر and مخزون. Every one of those is ALREADY a real row in public.books
-- (own id, own URL, own stock ledger, own gallery), which is better than modelling editions
-- as variants of one product — nothing about price/stock/orders needs to change.
--
-- The only thing missing is the relationship between those sibling rows. `work_id` adds it
-- without touching anything else, so this migration is purely additive: an un-migrated
-- storefront keeps working, and a book with no work_id behaves exactly as before.

create table if not exists public.book_works (
  id uuid primary key default gen_random_uuid(),
  -- Display name of the work. Deliberately not unique and not derived: the canonical name
  -- of a work is often not identical to any single edition's title.
  title_ar text not null check (char_length(trim(title_ar)) between 1 and 300),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.books add column if not exists work_id uuid
  references public.book_works(id) on delete set null;

create index if not exists books_work_id_idx on public.books (work_id);

-- `books` uses column-level grants (see 20260927230000_audited_inventory_management.sql), so
-- a new column is NOT writable by an admin until it is granted. Without these two lines the
-- "link editions" save silently affects zero rows.
grant update (work_id) on public.books to authenticated;
grant insert (work_id) on public.books to authenticated;

alter table public.book_works enable row level security;

drop policy if exists "book_works_public_read" on public.book_works;
create policy "book_works_public_read"
  on public.book_works for select
  using (true);

drop policy if exists "book_works_admin_write" on public.book_works;
create policy "book_works_admin_write"
  on public.book_works for all
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.book_works to anon, authenticated;
grant insert, update, delete on public.book_works to authenticated;

-- Edition counts for the catalogue badge. PostgREST cannot GROUP BY, and counting per card
-- would mean one query per book — this returns one row per work (tens of rows, not hundreds)
-- and is cached client-side next to categories. Additive and read-only.
create or replace function public.work_edition_counts()
returns table (work_id uuid, edition_count int)
language sql
stable
security invoker
set search_path = public
as $$
  select b.work_id, count(*)::int
    from public.books b
   where b.is_active
     and b.work_id is not null
   group by b.work_id;
$$;

revoke all on function public.work_edition_counts() from public;
grant execute on function public.work_edition_counts() to anon, authenticated;
