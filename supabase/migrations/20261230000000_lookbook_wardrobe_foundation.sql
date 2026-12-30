create extension if not exists pgcrypto;

create table public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_code text not null,
  name text not null,
  category text not null check (category in ('Tops','Bottoms','Dresses','Outerwear','Shoes','Bags','Accessories')),
  subcategory text, color text, fabric text, style text,
  occasion text[] not null default '{}', season text[] not null default '{}',
  original_path text not null, processed_path text, notes text,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, item_code)
);
create index wardrobe_items_user_category_idx on public.wardrobe_items(user_id, category);
create index wardrobe_items_user_created_idx on public.wardrobe_items(user_id, created_at desc);

create table public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Untitled look', occasion text, notes text,
  is_favorite boolean not null default false, illustration_path text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index outfits_user_created_idx on public.outfits(user_id, created_at desc);

create table public.outfit_items (
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  wardrobe_item_id uuid not null references public.wardrobe_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key(outfit_id, wardrobe_item_id)
);
create table public.planner_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  outfit_id uuid references public.outfits(id) on delete set null,
  event_date date not null, title text not null default 'Outfit plan',
  occasion text, notes text, created_at timestamptz not null default now()
);
create index planner_events_user_date_idx on public.planner_events(user_id, event_date);

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, description text, created_at timestamptz not null default now()
);
create table public.collection_outfits (
  collection_id uuid not null references public.collections(id) on delete cascade,
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key(collection_id, outfit_id)
);

alter table public.wardrobe_items enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_items enable row level security;
alter table public.planner_events enable row level security;
alter table public.collections enable row level security;
alter table public.collection_outfits enable row level security;

create policy "Users manage their wardrobe" on public.wardrobe_items for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their outfits" on public.outfits for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their outfit items" on public.outfit_items for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their planner events" on public.planner_events for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their collections" on public.collections for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage collection outfits" on public.collection_outfits for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe', 'wardrobe', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;

create policy "Users upload wardrobe images to own folder" on storage.objects for insert to authenticated with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users read own wardrobe images" on storage.objects for select to authenticated using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users update own wardrobe images" on storage.objects for update to authenticated using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users delete own wardrobe images" on storage.objects for delete to authenticated using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);