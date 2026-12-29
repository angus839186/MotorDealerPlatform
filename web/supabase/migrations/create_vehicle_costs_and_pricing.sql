begin;

-- 每台車可以有多筆成本。
create table public.vehicle_costs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  vehicle_id uuid not null,

  title text not null
    check (char_length(trim(title)) between 1 and 100),

  amount numeric(14, 2) not null
    check (
      amount >= 0
      and amount < 'Infinity'::numeric
    ),

  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),

  foreign key (shop_id, vehicle_id)
    references public.vehicles (shop_id, id)
);

create index vehicle_costs_shop_vehicle_idx
on public.vehicle_costs (
  shop_id,
  vehicle_id,
  created_at,
  id
);

-- 每台車只有一筆目前的預計售價。
-- 未設定售價時，不建立這筆資料。
create table public.vehicle_pricing (
  shop_id uuid not null,
  vehicle_id uuid not null,

  expected_price numeric(14, 2) not null
    check (
      expected_price >= 0
      and expected_price < 'Infinity'::numeric
    ),

  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),

  primary key (shop_id, vehicle_id),

  foreign key (shop_id, vehicle_id)
    references public.vehicles (shop_id, id)
);

alter table public.vehicle_costs
  enable row level security;

alter table public.vehicle_pricing
  enable row level security;

revoke all
on table public.vehicle_costs, public.vehicle_pricing
from public, anon, authenticated;

-- 此階段只開放符合權限的查詢。
-- 寫入流程稍後由專用函式處理。
grant select
on table public.vehicle_costs, public.vehicle_pricing
to authenticated;

-- 獨立檢查成本／售價權限。
-- 不因具有基本資料權限，就自動開放財務資料。
create function private.can_view_vehicle_finance(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_page_key text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_page_key in ('costs', 'pricing')
    and private.has_vehicle_page_access(
      p_shop_id,
      p_page_key,
      'view'
    )
    and exists (
      select 1
      from public.vehicles as vehicle
      where vehicle.shop_id = p_shop_id
        and vehicle.id = p_vehicle_id
        and vehicle.deleted_at is null
        and vehicle.deleted_by is null
    );
$$;

revoke all
on function private.can_view_vehicle_finance(uuid, uuid, text)
from public, anon, authenticated;

grant usage on schema private to authenticated;

grant execute
on function private.can_view_vehicle_finance(uuid, uuid, text)
to authenticated;

create policy vehicle_costs_select
on public.vehicle_costs
for select
to authenticated
using (
  private.can_view_vehicle_finance(
    shop_id,
    vehicle_id,
    'costs'
  )
);

create policy vehicle_pricing_select
on public.vehicle_pricing
for select
to authenticated
using (
  private.can_view_vehicle_finance(
    shop_id,
    vehicle_id,
    'pricing'
  )
);

commit;