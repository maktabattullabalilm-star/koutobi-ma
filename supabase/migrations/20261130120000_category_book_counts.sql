-- Per-category book counts, as an aggregate.
--
-- `getCategories` used to download every active book's `categories` array (475 rows) just to
-- count how many books each category holds — a second full table scan on every cache miss,
-- and the last read still hitting PostgREST directly from the browser. This returns one row
-- per category instead.
--
-- Categories are stored as text NAMES inside `books.categories` (there is no FK), so the
-- output is keyed by name to match `categories.name_ar`.
--
-- Additive and read-only; the client falls back to the old client-side count if the RPC is
-- not present, so an un-migrated database keeps working.

create or replace function public.category_book_counts()
returns table (name text, book_count int)
language sql
stable
security invoker
set search_path = public
as $$
  select category_name as name, count(*)::int as book_count
    from public.books b,
         unnest(b.categories) as category_name
   where b.is_active
     and category_name is not null
   group by category_name;
$$;

revoke all on function public.category_book_counts() from public;
grant execute on function public.category_book_counts() to anon, authenticated;
