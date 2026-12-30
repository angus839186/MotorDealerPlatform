begin;

-- 此 View 明確檢查車行、基本資料與選填資料權限。
create view public.vehicle_inventory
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

  case
    when private.has_vehicle_page_access(
      vehicle.shop_id, 'additional', 'view'
    ) then vehicle.preparation_status
    else null
  end as preparation_status

from public.vehicles as vehicle

left join public.vehicle_brands as brand
  on brand.shop_id = vehicle.shop_id
  and brand.id = vehicle.brand_id

left join public.vehicle_models as model
  on model.shop_id = vehicle.shop_id
  and model.brand_id = vehicle.brand_id
  and model.id = vehicle.model_id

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

commit;