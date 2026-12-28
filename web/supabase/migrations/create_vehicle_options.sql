begin;

create table public.vehicle_options (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),

  category text not null
    check (
      category in (
        'acquisition_source',
        'registration_status',
        'preparation_status'
      )
    ),

  name text not null
    check (char_length(trim(name)) between 1 and 100),

  is_active boolean not null default true,
  created_at timestamptz not null default now(),

  unique (shop_id, id)
);

create unique index vehicle_options_category_name_unique
  on public.vehicle_options (
    shop_id,
    category,
    lower(trim(name))
  );

alter table public.vehicle_options enable row level security;

revoke all on table public.vehicle_options
  from public, anon, authenticated;

grant select, insert, update
  on table public.vehicle_options
  to authenticated;

-- 有效成員讀取自己車行的選項
create policy vehicle_options_select_members
on public.vehicle_options
for select
to authenticated
using (
  exists (
    select 1
    from public.shop_members as member
    join public.shops as shop on shop.id = member.shop_id
    where member.shop_id = vehicle_options.shop_id
      and member.user_id = (select auth.uid())
      and member.is_active = true
      and shop.status = 'active'
  )
);

-- 有效老闆管理自己車行的選項
create policy vehicle_options_manage_owner
on public.vehicle_options
for all
to authenticated
using (private.is_shop_owner(shop_id))
with check (private.is_shop_owner(shop_id));

commit;