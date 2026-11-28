-- Widen the «الطبعات» suggestion payload so a reviewer can judge a group without opening
-- each book: same title from two publishers looks identical when the row only shows the
-- publisher, a 32px cover and a price.
--
-- Only the JSON keys change; grouping, paging and filtering are untouched. `description_ar`
-- is truncated here rather than in the browser: a 2 KB description × 12 members × 20 groups
-- would be ~480 KB per page, while the reviewers only need the opening lines.

create or replace function public.admin_suggest_work_groups(p_limit int default 20, p_offset int default 0)
returns table (
  head text,
  title_ar text,
  author_ar text,
  member_count int,
  total_count bigint,
  books jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  with normalized as (
    select
      b.id, b.title_ar, b.subtitle_ar, b.author_ar, b.publisher_ar,
      b.pages, b.price, b.old_price, b.cover_image, b.stock_qty,
      b.is_out_of_stock, b.work_id, b.created_at,
      b.edition_ar, b.size_ar, b.binding_ar, b.paper_ar, b.isbn,
      b.categories,
      left(coalesce(b.description_ar, ''), 400) as description_ar,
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
  heads as (
    select n.*, lower(n.head) as head_key from normalized n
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
          'id', id, 'title_ar', title_ar, 'subtitle_ar', subtitle_ar,
          'author_ar', author_ar, 'publisher_ar', publisher_ar,
          'pages', pages, 'price', price, 'old_price', old_price,
          'cover_image', cover_image, 'stock_qty', stock_qty,
          'is_out_of_stock', is_out_of_stock, 'work_id', work_id,
          'edition_ar', edition_ar, 'size_ar', size_ar, 'binding_ar', binding_ar,
          'paper_ar', paper_ar, 'isbn', isbn, 'categories', categories,
          'description_ar', description_ar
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
