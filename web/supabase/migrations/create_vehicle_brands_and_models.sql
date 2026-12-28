begin;

-- 品牌
create table public.vehicle_brands (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  name text not null
    check (char_length(trim(name)) between 1 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (shop_id, id)
);

create unique index vehicle_brands_shop_name_unique
  on public.vehicle_brands (shop_id, lower(trim(name)));

-- 車型
create table public.vehicle_models (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  brand_id uuid not null,
  name text not null
    check (char_length(trim(name)) between 1 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),

  foreign key (shop_id, brand_id)
    references public.vehicle_brands (shop_id, id)
);

create unique index vehicle_models_brand_name_unique
  on public.vehicle_models (shop_id, brand_id, lower(trim(name)));

alter table public.vehicle_brands enable row level security;
alter table public.vehicle_models enable row level security;

revoke all on table public.vehicle_brands, public.vehicle_models
  from public, anon, authenticated;

grant select, insert, update
  on table public.vehicle_brands, public.vehicle_models
  to authenticated;

-- 有效成員讀取自己車行的品牌
create policy vehicle_brands_select_members
on public.vehicle_brands
for select
to authenticated
using (
  exists (
    select 1
    from public.shop_members as member
    join public.shops as shop on shop.id = member.shop_id
    where member.shop_id = vehicle_brands.shop_id
      and member.user_id = (select auth.uid())
      and member.is_active = true
      and shop.status = 'active'
  )
);

-- 老闆管理自己的品牌
create policy vehicle_brands_manage_owner
on public.vehicle_brands
for all
to authenticated
using (private.is_shop_owner(shop_id))
with check (private.is_shop_owner(shop_id));

-- 車型透過品牌的 RLS，限制為可讀取品牌所屬的車型
create policy vehicle_models_select_members
on public.vehicle_models
for select
to authenticated
using (
  exists (
    select 1
    from public.vehicle_brands as brand
    where brand.shop_id = vehicle_models.shop_id
      and brand.id = vehicle_models.brand_id
  )
);

-- 老闆管理自己的車型
create policy vehicle_models_manage_owner
on public.vehicle_models
for all
to authenticated
using (private.is_shop_owner(shop_id))
with check (private.is_shop_owner(shop_id));

commit;