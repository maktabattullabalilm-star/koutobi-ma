-- ============================================================
--  Multi-category books (1.3.5)
--
--  A book can now belong to several categories at once:
--    books.categories text[]  -> the full set (primary included)
--    books.category   text    -> the PRIMARY category (kept for compact labels)
--  A trigger + CHECK keep the primary a member of the set on every write.
-- ============================================================

alter table public.books
  add column if not exists categories text[] not null default '{}';

-- Backfill: every existing book's set is exactly its (single) category.
update public.books
   set categories = array[category]
 where category is not null
   and (categories is null or categories = '{}');

-- Invariant: the primary category is always a member of the set.
create or replace function public.sync_book_categories()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.category is not null then
    if new.categories is null or new.categories = '{}' then
      new.categories := array[new.category];
    elsif not (new.category = any(new.categories)) then
      new.categories := array_prepend(new.category, new.categories);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_book_categories() from public, anon, authenticated;

drop trigger if exists books_sync_categories on public.books;
create trigger books_sync_categories
before insert or update of category, categories on public.books
for each row execute function public.sync_book_categories();

alter table public.books drop constraint if exists books_primary_category_in_list;
alter table public.books add constraint books_primary_category_in_list
  check (category is null or category = any(categories));

create index if not exists books_categories_gin_idx
  on public.books using gin (categories);

-- Column-level writes (see 20260927230000_audited_inventory_management.sql):
-- the new array must be writable by admins like the other columns.
grant update (categories) on public.books to authenticated;
grant insert (categories) on public.books to authenticated;

-- Rename/reassign a category value inside every book's array — PostgREST cannot
-- edit array elements, so the admin rename + guarded-delete flows call this RPC.
create or replace function public.admin_replace_book_category(p_old text, p_new text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  affected integer;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'admin required';
  end if;
  if coalesce(p_old, '') = '' or coalesce(p_new, '') = '' then
    raise exception 'bad category values';
  end if;
  update public.books
     set categories = array(select distinct unnest(array_replace(categories, p_old, p_new))),
         category   = case when category = p_old then p_new else category end
   where categories && array[p_old];
  get diagnostics affected = row_count;
  return affected;
end;
$$;
revoke all on function public.admin_replace_book_category(text, text) from public, anon;
grant execute on function public.admin_replace_book_category(text, text) to authenticated;
