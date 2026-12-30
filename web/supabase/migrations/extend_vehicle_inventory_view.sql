begin;

-- 確認上一階段已完成，避免覆蓋到舊版 View 結構。
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'vehicles'
      and column_name = 'preparation_status'
  ) then
    raise exception '請先執行 remove_vehicle_preparation_status.sql'
      using errcode = '55000';
  end if;
end;
$$;

-- 既有與新建車輛預設皆為未上架。
alter table public.vehicles
  add column is_listed boolean not null default false;

-- 僅開放讀取，不開放直接修改上架狀態。
grant select (is_listed)
on public.vehicles
to authenticated;

create index vehicles_shop_listing_acquired_idx
on public.vehicles (
  shop_id,
  is_listed,
  acquired_on desc,
  id
);

-- 保留既有欄位順序，將新欄位附加在最後。
create or replace view public.vehicle_inventory
with (
  security_barrier = true,
  security_invoker = false
)
as
select
  vehicle.id,
  vehicle.shop_id,
  vehicle.brand_id,
  vehicle.model_id,
  vehicle.license_plate,
  vehicle.acquired_on,
  vehicle.created_at,

  case
    when brand.id is not null then
      jsonb_build_object('name', brand.name)
    else null
  end as brand,

  case
    when model.id is not null then
      jsonb_build_object('name', model.name)
    else null
  end as model,

  case
    when private.has_vehicle_page_access(
      vehicle.shop_id, 'additional', 'view'
    ) then vehicle.parking_location
    else null
  end as parking_location,

  case
    when private.has_vehicle_page_access(
      vehicle.shop_id, 'additional', 'view'
    ) then vehicle.manufacture_year
    else null
  end as manufacture_year,

  case
    when private.has_vehicle_page_access(
      vehicle.shop_id, 'additional', 'view'
    ) then vehicle.displacement_cc
    else null
  end as displacement_cc,

  case
    when private.has_vehicle_page_access(
      vehicle.shop_id, 'additional', 'view'
    ) then vehicle.mileage_km
    else null
  end as mileage_km,

  case
    when private.has_vehicle_page_access(
      vehicle.shop_id, 'additional', 'view'
    ) then vehicle.registration_status
    else null
  end as registration_status,

  vehicle.is_listed,

  case
    when private.has_vehicle_page_access(
      vehicle.shop_id, 'pricing', 'view'
    ) then pricing.expected_price
    else null
  end as expected_price,

  concat_ws(
    ' ',
    vehicle.license_plate,
    brand.name,
    model.name
  ) as search_text

from public.vehicles as vehicle

left join public.vehicle_brands as brand
  on brand.shop_id = vehicle.shop_id
  and brand.id = vehicle.brand_id

left join public.vehicle_models as model
  on model.shop_id = vehicle.shop_id
  and model.brand_id = vehicle.brand_id
  and model.id = vehicle.model_id

left join public.vehicle_pricing as pricing
  on pricing.shop_id = vehicle.shop_id
  and pricing.vehicle_id = vehicle.id

where vehicle.deleted_at is null
  and vehicle.deleted_by is null
  and private.has_vehicle_page_access(
    vehicle.shop_id,
    'basic',
    'view'
  );

revoke all
on public.vehicle_inventory
from public, anon, authenticated;

grant select
on public.vehicle_inventory
to authenticated;

notify pgrst, 'reload schema';

commit;