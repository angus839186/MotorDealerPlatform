begin;

-- 一、庫存只顯示沒有有效成交紀錄的車輛。
-- 保留原本欄位順序及分頁權限限制。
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

  case when brand.id is not null
    then jsonb_build_object('name', brand.name)
    else null
  end as brand,

  case when model.id is not null
    then jsonb_build_object('name', model.name)
    else null
  end as model,

  case when private.has_vehicle_page_access(
    vehicle.shop_id, 'additional', 'view'
  ) then vehicle.parking_location end as parking_location,

  case when private.has_vehicle_page_access(
    vehicle.shop_id, 'additional', 'view'
  ) then vehicle.manufacture_year end as manufacture_year,

  case when private.has_vehicle_page_access(
    vehicle.shop_id, 'additional', 'view'
  ) then vehicle.displacement_cc end as displacement_cc,

  case when private.has_vehicle_page_access(
    vehicle.shop_id, 'additional', 'view'
  ) then vehicle.mileage_km end as mileage_km,

  case when private.has_vehicle_page_access(
    vehicle.shop_id, 'additional', 'view'
  ) then vehicle.registration_status end as registration_status,

  vehicle.is_listed,

  case when private.has_vehicle_page_access(
    vehicle.shop_id, 'pricing', 'view'
  ) then pricing.expected_price end as expected_price,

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
    vehicle.shop_id, 'basic', 'view'
  )

  and not exists (
    select 1
    from public.vehicle_sales as sale
    where sale.shop_id = vehicle.shop_id
      and sale.vehicle_id = vehicle.id
      and sale.status in ('pending', 'delivered')
  );

revoke all on public.vehicle_inventory
from public, anon, authenticated;

grant select on public.vehicle_inventory
to authenticated;


-- 二、銷售列表使用獨立權限。
-- 只顯示未交車、已交車；取消紀錄仍留在原始資料表。
create view public.vehicle_sales_list
with (
  security_barrier = true,
  security_invoker = false
)
as
select
  sale.id,
  sale.shop_id,
  sale.vehicle_id,
  sale.sold_on,
  sale.actual_price,
  sale.status,
  sale.version,
  sale.delivered_at,

  vehicle.license_plate,
  vehicle.brand_id,
  vehicle.model_id,
  vehicle.registration_status,
  vehicle.manufacture_year,

  brand.name as brand_name,
  model.name as model_name,

  greatest(
    sale.last_edited_at,
    vehicle.last_edited_at
  ) as last_edited_at,

  case
    when editor.username is not null then
      coalesce(
        nullif(trim(editor.display_name), ''),
        '使用者'
      ) || '（' || editor.username || '）'
    else
      coalesce(
        nullif(trim(editor.display_name), ''),
        '使用者'
      )
  end as editor_name,

  concat_ws(
    ' ',
    vehicle.license_plate,
    brand.name,
    model.name
  ) as search_text

from public.vehicle_sales as sale

join public.vehicles as vehicle
  on vehicle.shop_id = sale.shop_id
  and vehicle.id = sale.vehicle_id

left join public.vehicle_brands as brand
  on brand.shop_id = vehicle.shop_id
  and brand.id = vehicle.brand_id

left join public.vehicle_models as model
  on model.shop_id = vehicle.shop_id
  and model.brand_id = vehicle.brand_id
  and model.id = vehicle.model_id

left join public.shop_members as editor
  on editor.shop_id = sale.shop_id
  and editor.user_id = (
    case
      when vehicle.last_edited_at > sale.last_edited_at
        then vehicle.last_edited_by
      else sale.last_edited_by
    end
  )

where sale.status in ('pending', 'delivered')
  and vehicle.deleted_at is null
  and vehicle.deleted_by is null
  and private.has_sales_access(sale.shop_id, 'view');

revoke all on public.vehicle_sales_list
from public, anon, authenticated;

grant select on public.vehicle_sales_list
to authenticated;


-- 三、阻擋已成交車輛重新上架或被刪除。
-- 即使使用者仍開著成交前的舊畫面，也由資料庫攔截。
create function private.guard_sold_vehicle_state()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    new.is_listed = true
    or new.deleted_at is not null
    or new.deleted_by is not null
  ) and exists (
    select 1
    from public.vehicle_sales as sale
    where sale.shop_id = new.shop_id
      and sale.vehicle_id = new.id
      and sale.status in ('pending', 'delivered')
  ) then
    raise exception '車輛已成交，不能上架或刪除'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all
on function private.guard_sold_vehicle_state()
from public, anon, authenticated;

create trigger vehicles_guard_sold_state
before update on public.vehicles
for each row
execute function private.guard_sold_vehicle_state();

notify pgrst, 'reload schema';

commit;