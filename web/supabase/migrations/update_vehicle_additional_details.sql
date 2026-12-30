begin;

create or replace function public.update_vehicle_additional_details(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_details jsonb,
  p_expected_last_edited_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_details public.vehicles%rowtype;
  v_last_edited_at timestamptz;

  v_allowed_keys text[] := array[
    'manufacture_year',
    'displacement_cc',
    'mileage_km',
    'parking_location',
    'condition_description',
    'registration_status',
    'insurance_due_on',
    'reinstatement_due_on',
    'emissions_due_on'
  ];
begin
  -- 必須能查看基本資料，並具有選填資料編輯權限。
  if not coalesce(
    private.has_vehicle_page_access(
      p_shop_id, 'basic', 'view'
    ),
    false
  ) or not coalesce(
    private.has_vehicle_page_access(
      p_shop_id, 'additional', 'edit'
    ),
    false
  ) then
    raise exception '沒有編輯車輛選填資料的權限'
      using errcode = '42501';
  end if;

  if p_vehicle_id is null then
    raise exception '缺少車輛 ID'
      using errcode = '22023';
  end if;

  if jsonb_typeof(p_details) is distinct from 'object' then
    raise exception '選填資料格式錯誤'
      using errcode = '22023';
  end if;

  -- 必須提供全部欄位；留空欄位使用 null。
  if not (p_details ?& v_allowed_keys) then
    raise exception '選填資料欄位不完整'
      using errcode = '22023';
  end if;

  -- 拒絕成本、售價、車行等額外欄位。
  if exists (
    select 1
    from jsonb_object_keys(p_details) as item(key)
    where not (item.key = any(v_allowed_keys))
  ) then
    raise exception '包含不允許修改的欄位'
      using errcode = '22023';
  end if;

  select *
  into v_details
  from jsonb_populate_record(
    null::public.vehicles,
    p_details
  );

  if (
    v_details.insurance_due_on is not null
    and not isfinite(v_details.insurance_due_on)
  ) or (
    v_details.reinstatement_due_on is not null
    and not isfinite(v_details.reinstatement_due_on)
  ) or (
    v_details.emissions_due_on is not null
    and not isfinite(v_details.emissions_due_on)
  ) then
    raise exception '期限日期格式錯誤'
      using errcode = '22023';
  end if;

  -- 與成本、售價等操作共用車輛版本檢查。
  select vehicle.last_edited_at
  into v_last_edited_at
  from public.vehicles as vehicle
  where vehicle.shop_id = p_shop_id
    and vehicle.id = p_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
  for update;

  if not found then
    return false;
  end if;

  if v_last_edited_at is distinct from
    p_expected_last_edited_at then
    return false;
  end if;

  update public.vehicles
  set
    manufacture_year = v_details.manufacture_year,
    displacement_cc = v_details.displacement_cc,
    mileage_km = v_details.mileage_km,
    parking_location = nullif(
      trim(v_details.parking_location), ''
    ),
    condition_description = nullif(
      trim(v_details.condition_description), ''
    ),
    registration_status = nullif(
      trim(v_details.registration_status), ''
    ),
    insurance_due_on = v_details.insurance_due_on,
    reinstatement_due_on = v_details.reinstatement_due_on,
    emissions_due_on = v_details.emissions_due_on
  where shop_id = p_shop_id
    and id = p_vehicle_id;

  -- 既有 trigger 會記錄最近編輯者與編輯時間。
  return true;
end;
$$;

revoke all
on function public.update_vehicle_additional_details(
  uuid, uuid, jsonb, timestamptz
)
from public, anon, authenticated;

grant execute
on function public.update_vehicle_additional_details(
  uuid, uuid, jsonb, timestamptz
)
to authenticated;

notify pgrst, 'reload schema';

commit;