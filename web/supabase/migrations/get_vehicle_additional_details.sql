begin;

create or replace function public.get_vehicle_additional_details(
  p_shop_id uuid,
  p_vehicle_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not coalesce(
    private.has_vehicle_page_access(
      p_shop_id, 'basic', 'view'
    ),
    false
  ) or not coalesce(
    private.has_vehicle_page_access(
      p_shop_id, 'additional', 'view'
    ),
    false
  ) then
    raise exception '沒有查看車輛選填資料的權限'
      using errcode = '42501';
  end if;

  select jsonb_build_object(
    'manufacture_year', vehicle.manufacture_year::text,
    'displacement_cc', vehicle.displacement_cc::text,
    'mileage_km', vehicle.mileage_km::text,
    'parking_location', vehicle.parking_location,
    'condition_description', vehicle.condition_description,
    'registration_status', vehicle.registration_status,
    'insurance_due_on', vehicle.insurance_due_on::text,
    'reinstatement_due_on', vehicle.reinstatement_due_on::text,
    'emissions_due_on', vehicle.emissions_due_on::text
  )
  into v_result
  from public.vehicles as vehicle
  where vehicle.shop_id = p_shop_id
    and vehicle.id = p_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null;

  return v_result;
end;
$$;

revoke all
on function public.get_vehicle_additional_details(uuid, uuid)
from public, anon, authenticated;

grant execute
on function public.get_vehicle_additional_details(uuid, uuid)
to authenticated;

notify pgrst, 'reload schema';

commit;