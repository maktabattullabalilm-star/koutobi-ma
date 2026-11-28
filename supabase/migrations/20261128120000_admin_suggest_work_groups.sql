-- Server-side edition grouping, for the admin «الطبعات» page.
--
-- The suggestions are intentionally computed in one place, not per page of books: duplicates
-- are found by comparing rows across the WHOLE catalogue, so paging 20 books at a time on the
-- client would silently miss any group whose members land on different pages. Grouping and
-- paging both happen here; the client only ever receives one page of groups.
--
-- The normalisation mirrors `directoryKey()` in src/lib/admin/directories.js and `headKey()`
-- in src/lib/admin/works.js so the server and the unit tests agree:
--   strip harakat/tatweel, unify أإآٱ→ا, ى→ي, ة→ه, lowercase, collapse spaces,
--   then take the title head (everything before the first " - ").
-- That head is the edition marker in this catalogue: 371 of 461 titles put the
-- publisher/author/size after " - ", and 66 of 69 blank-author rows carry the author there.
--
-- Additive and read-only.

create or replace function public.admin_suggest_work_groups(p_limit int default 20, p_offset int default 0)
returns table (
  head text,
  title_ar text,          -- first title seen, for display
  author_ar text,         -- most common non-empty author, a review hint only
  member_count int,
  total_count bigint,     -- total groups before paging, so the client can paginate
  books jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  with normalized as (
    select
      b.id,
      b.title_ar,
      b.author_ar,
      b.publisher_ar,
      b.pages,
      b.price,
      b.cover_image,
      b.stock_qty,
      b.is_out_of_stock,
      b.work_id,
      b.created_at,
      btrim(regexp_replace(
        regexp_replace(
          regexp_replace(
            regexp_replace(
              regexp_replace(
                split_part(coalesce(b.title_ar, ''), ' - ', 1),
                '[\u064B-\u0652\u0670\u0640]', '', 'g'),
              '[أإآٱ]', 'ا', 'g'),
            'ى', 'ي', 'g'),
          'ة', 'ه', 'g'),
        '\s+', ' ', 'g')
      ) as head
    from public.books b
    where b.is_active
  ),
  -- Postgres has no lower() for Arabic beyond ASCII folding, so compare the folded head
  -- case-insensitively only where it matters; Arabic has no case.
  heads as (
    select n.*, lower(n.head) as head_key
    from normalized n
  ),
  grouped as (
    select
      head_key,
      count(*)::int as member_count,
      min(title_ar) as title_ar,
      (array_agg(nullif(btrim(author_ar), '') order by created_at desc)
         filter (where nullif(btrim(author_ar), '') is not null))[1] as author_ar,
      jsonb_agg(
        jsonb_build_object(
          'id', id,
          'title_ar', title_ar,
          'author_ar', author_ar,
          'publisher_ar', publisher_ar,
          'pages', pages,
          'price', price,
          'cover_image', cover_image,
          'stock_qty', stock_qty,
          'is_out_of_stock', is_out_of_stock,
          'work_id', work_id
        )
        order by coalesce(price, 0), title_ar
      ) as books
    from heads
    where length(head_key) >= 8                                  -- generic: too short to identify
      and head_key not in ('مصحف', 'مصحف تجويد', 'القران', 'القران الكريم', 'قران')
    group by head_key
    having count(*) between 2 and 12                              -- 31 mushafs share one head
       -- already one work: nothing to suggest
       and not (
         count(distinct work_id) = 1
         and count(work_id) = count(*)
       )
  ),
  counted as (
    select g.*, count(*) over () as total_count from grouped g
  )
  select
    c.head_key as head,
    c.title_ar,
    c.author_ar,
    c.member_count,
    c.total_count,
    c.books
  from counted c
  order by c.member_count desc, c.head_key
  limit greatest(1, least(coalesce(p_limit, 20), 100))
  offset greatest(0, coalesce(p_offset, 0));
$$;

revoke all on function public.admin_suggest_work_groups(int, int) from public, anon;
grant execute on function public.admin_suggest_work_groups(int, int) to authenticated;
