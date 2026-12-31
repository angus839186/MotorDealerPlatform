begin;

create or replace function public.get_vehicle_deadline_notifications(
  p_shop_id uuid
)
returns table (
  vehicle_id uuid,
  license_plate text,
  brand_name text,
  model_name text,
  deadline_type text,
  due_on date,
  days_remaining integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with calendar as (
    select
      (current_timestamp at time zone 'Asia/Taipei')::date
        as today
  )
  select
    vehicle.id as vehicle_id,
    vehicle.license_plate,
    coalesce(brand.name, '品牌資料不可用') as brand_name,
    coalesce(model.name, '車型資料不可用') as model_name,
    deadline.deadline_type,
    deadline.due_on,

    case
      when isfinite(deadline.due_on) then
        deadline.due_on - calendar.today
      else null
    end as days_remaining

  from public.vehicles as vehicle

  cross join calendar

  cross join lateral (
    values
      ('insurance'::text, vehicle.insurance_due_on),
      ('emissions'::text, vehicle.emissions_due_on)
  ) as deadline(deadline_type, due_on)

  left join public.vehicle_brands as brand
    on brand.shop_id = vehicle.shop_id
    and brand.id = vehicle.brand_id

  left join public.vehicle_models as model
    on model.shop_id = vehicle.shop_id
    and model.brand_id = vehicle.brand_id
    and model.id = vehicle.model_id

  where vehicle.shop_id = p_shop_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null

    and private.has_vehicle_page_access(
      vehicle.shop_id, 'basic', 'view'
    )

    and private.has_vehicle_page_access(
      vehicle.shop_id, 'additional', 'view'
    )

    and not exists (
      select 1
      from public.vehicle_sales as sale
      where sale.shop_id = vehicle.shop_id
        and sale.vehicle_id = vehicle.id
        and sale.status in ('pending', 'delivered')
    )

    and deadline.due_on is not null
    and isfinite(deadline.due_on)
    and deadline.due_on <= calendar.today + 30

  order by
    deadline.due_on,
    vehicle.license_plate,
    vehicle.id,
    deadline.deadline_type;
$$;

revoke all
on function public.get_vehicle_deadline_notifications(uuid)
from public, anon, authenticated;

grant execute
on function public.get_vehicle_deadline_notifications(uuid)
to authenticated;

notify pgrst, 'reload schema';

commit;