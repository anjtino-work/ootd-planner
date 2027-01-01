-- Allocate the lowest available item code per user and category.
-- The transaction-scoped advisory lock prevents two simultaneous uploads
-- for the same user/category from receiving the same code.
create or replace function public.add_wardrobe_item(
  p_name text,
  p_category text,
  p_subcategory text,
  p_color text,
  p_original_path text
)
returns public.wardrobe_items
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_prefix text;
  v_number integer;
  v_item public.wardrobe_items;
begin
  if v_user_id is null then
    raise exception 'You must be signed in to add a wardrobe item.';
  end if;

  v_prefix := case p_category
    when 'Tops' then 'T'
    when 'Bottoms' then 'B'
    when 'Dresses' then 'D'
    when 'Outerwear' then 'O'
    when 'Shoes' then 'S'
    when 'Bags' then 'G'
    when 'Accessories' then 'A'
    else null
  end;

  if v_prefix is null then
    raise exception 'Unsupported wardrobe category: %', p_category;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text || ':' || p_category, 0));

  select candidate into v_number
  from generate_series(1, 999999) as candidate
  where not exists (
    select 1
    from public.wardrobe_items wi
    where wi.user_id = v_user_id
      and wi.item_code = v_prefix || lpad(candidate::text, 3, '0')
  )
  order by candidate
  limit 1;

  if v_number is null then
    raise exception 'No available item codes remain for this category.';
  end if;

  insert into public.wardrobe_items
    (user_id, item_code, name, category, subcategory, color, original_path)
  values
    (v_user_id, v_prefix || lpad(v_number::text, 3, '0'),
     p_name, p_category, p_subcategory, p_color, p_original_path)
  returning * into v_item;

  return v_item;
end;
$$;

revoke all on function public.add_wardrobe_item(text, text, text, text, text) from public;
grant execute on function public.add_wardrobe_item(text, text, text, text, text) to authenticated;
