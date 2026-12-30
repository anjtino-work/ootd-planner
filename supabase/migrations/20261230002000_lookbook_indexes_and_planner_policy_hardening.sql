create index if not exists outfit_items_user_id_idx on public.outfit_items(user_id);
create index if not exists outfit_items_wardrobe_item_id_idx on public.outfit_items(wardrobe_item_id);
create index if not exists collection_outfits_user_id_idx on public.collection_outfits(user_id);
create index if not exists collection_outfits_outfit_id_idx on public.collection_outfits(outfit_id);
create index if not exists collections_user_id_idx on public.collections(user_id);
create index if not exists planner_events_outfit_id_idx on public.planner_events(outfit_id);

drop policy if exists "Users manage their planner events" on public.planner_events;
create policy "Users manage their planner events" on public.planner_events for all to authenticated
using ((select auth.uid()) = user_id and (outfit_id is null or exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid()))))
with check ((select auth.uid()) = user_id and (outfit_id is null or exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid()))));