-- Author and publisher hub pages.
--
-- The storefront now links every author / publisher mention on a product page to a
-- dedicated page listing that author's or publisher's books. Those pages show a short
-- editable intro blurb, so the canonical directory rows gain a `bio`.
--
-- Book counts per author / publisher are needed by the admin directory screen; a books
-- table scan there would grow with the catalogue, so it is one aggregate RPC — the same
-- pattern as `category_book_counts()`.
--
-- Additive: `bio` is nullable and the RPC is new. An un-migrated database keeps the
-- storefront working (the pages simply render without an intro).

alter table public.authors add column if not exists bio text;
alter table public.publishers add column if not exists bio text;

alter table public.authors drop constraint if exists authors_bio_len;
alter table public.authors add constraint authors_bio_len
  check (bio is null or char_length(bio) <= 2000);
alter table public.publishers drop constraint if exists publishers_bio_len;
alter table public.publishers add constraint publishers_bio_len
  check (bio is null or char_length(bio) <= 2000);

-- `authors` / `publishers` grant plain insert/update to authenticated (not column-level), so
-- `bio` is writable by an admin with no extra grant.

create or replace function public.directory_book_counts()
returns table (kind text, name text, book_count int)
language sql
stable
security invoker
set search_path = public
as $$
  select 'author'::text as kind, b.author_ar as name, count(*)::int as book_count
    from public.books b
   where b.is_active
     and b.author_ar is not null
     and btrim(b.author_ar) <> ''
   group by b.author_ar
  union all
  select 'publisher'::text as kind, b.publisher_ar as name, count(*)::int as book_count
    from public.books b
   where b.is_active
     and b.publisher_ar is not null
     and btrim(b.publisher_ar) <> ''
   group by b.publisher_ar;
$$;

revoke all on function public.directory_book_counts() from public;
grant execute on function public.directory_book_counts() to anon, authenticated;
