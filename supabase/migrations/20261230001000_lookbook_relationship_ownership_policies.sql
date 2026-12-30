drop policy if exists "Users manage their outfit items" on public.outfit_items;
create policy "Users manage their outfit items" on public.outfit_items for all to authenticated
using ((select auth.uid()) = user_id and exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid())) and exists (select 1 from public.wardrobe_items w where w.id = wardrobe_item_id and w.user_id = (select auth.uid())))
with check ((select auth.uid()) = user_id and exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid())) and exists (select 1 from public.wardrobe_items w where w.id = wardrobe_item_id and w.user_id = (select auth.uid())));

drop policy if exists "Users manage collection outfits" on public.collection_outfits;
create policy "Users manage collection outfits" on public.collection_outfits for all to authenticated
using ((select auth.uid()) = user_id and exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid())) and exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid())))
with check ((select auth.uid()) = user_id and exists (select 1 from public.collections c where c.id = collection_id and c.user_id = (select auth.uid())) and exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid())));