begin;

create function public.create_vehicle_with_finance(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_vehicle jsonb,
  p_costs jsonb default '[]'::jsonb,
  p_expected_price numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_vehicle public.vehicles%rowtype;
  v_cost jsonb;
  v_title text;
  v_amount numeric;
begin
  v_user_id := (select auth.uid());

  -- 確認登入者有此車行的新增權限。
  if v_user_id is null
    or not coalesce(
      private.can_create_vehicle(p_shop_id),
      false
    ) then
    raise exception '沒有新增車輛的權限'
      using errcode = '42501';
  end if;

  if p_vehicle_id is null then
    raise exception '缺少車輛 ID'
      using errcode = '22023';
  end if;

  if jsonb_typeof(p_vehicle) is distinct from 'object' then
    raise exception '車輛資料格式錯誤'
      using errcode = '22023';
  end if;

  if jsonb_typeof(p_costs) is distinct from 'array' then
    raise exception '成本資料必須是陣列'
      using errcode = '22023';
  end if;

  -- 有填成本，才要求成本編輯權限。
  if jsonb_array_length(p_costs) > 0
    and not coalesce(
      private.has_vehicle_page_access(
        p_shop_id,
        'costs',
        'edit'
      ),
      false
    ) then
    raise exception '沒有成本編輯權限'
      using errcode = '42501';
  end if;

  -- 有填售價，才要求售價編輯權限。
  if p_expected_price is not null then
    if not coalesce(
      private.has_vehicle_page_access(
        p_shop_id,
        'pricing',
        'edit'
      ),
      false
    ) then
      raise exception '沒有售價編輯權限'
        using errcode = '42501';
    end if;

    if p_expected_price < 0
      or p_expected_price >= 1000000000000
      or p_expected_price <> round(p_expected_price, 2) then
      raise exception '預計售價須為非負數，最多兩位小數，且小於一兆'
        using errcode = '22023';
    end if;
  end if;

  -- 使用既有欄位型別解析資料。
  -- 寫入時仍只使用下方明列的欄位。
  select *
  into v_vehicle
  from jsonb_populate_record(
    null::public.vehicles,
    p_vehicle
  );

  if v_vehicle.brand_id is null
    or v_vehicle.model_id is null
    or nullif(trim(v_vehicle.license_plate), '') is null
    or v_vehicle.acquired_on is null then
    raise exception '請填寫品牌、車型、車牌與收購日期'
      using errcode = '22023';
  end if;

  if not isfinite(v_vehicle.acquired_on)
    or (
      v_vehicle.insurance_due_on is not null
      and not isfinite(v_vehicle.insurance_due_on)
    )
    or (
      v_vehicle.reinstatement_due_on is not null
      and not isfinite(v_vehicle.reinstatement_due_on)
    )
    or (
      v_vehicle.emissions_due_on is not null
      and not isfinite(v_vehicle.emissions_due_on)
    ) then
    raise exception '日期格式錯誤'
      using errcode = '22023';
  end if;

  -- 必須使用自己車行目前啟用的品牌與車型。
  -- 鎖定選項，避免儲存期間被同時停用。
  perform 1
  from public.vehicle_models as model
  join public.vehicle_brands as brand
    on brand.shop_id = model.shop_id
    and brand.id = model.brand_id
  where model.shop_id = p_shop_id
    and model.id = v_vehicle.model_id
    and model.brand_id = v_vehicle.brand_id
    and model.is_active = true
    and brand.is_active = true
  for share of model, brand;

  if not found then
    raise exception '品牌或車型不存在、已停用或不屬於此車行'
      using errcode = '42501';
  end if;

  insert into public.vehicles (
    id,
    shop_id,
    created_by,
    brand_id,
    model_id,
    license_plate,
    acquired_on,
    parking_location,
    condition_description,
    manufacture_year,
    displacement_cc,
    mileage_km,
    insurance_due_on,
    reinstatement_due_on,
    emissions_due_on,
    registration_status,
    preparation_status
  )
  values (
    p_vehicle_id,
    p_shop_id,
    v_user_id,
    v_vehicle.brand_id,
    v_vehicle.model_id,
    trim(v_vehicle.license_plate),
    v_vehicle.acquired_on,
    nullif(trim(v_vehicle.parking_location), ''),
    nullif(trim(v_vehicle.condition_description), ''),
    v_vehicle.manufacture_year,
    v_vehicle.displacement_cc,
    v_vehicle.mileage_km,
    v_vehicle.insurance_due_on,
    v_vehicle.reinstatement_due_on,
    v_vehicle.emissions_due_on,
    case
      when p_vehicle ? 'registration_status'
        then v_vehicle.registration_status
      else '一般'
    end,
    case
      when p_vehicle ? 'preparation_status'
        then v_vehicle.preparation_status
      else '未整備'
    end
  );

  -- 成本逐筆驗證與新增。
  for v_cost in
    select value
    from jsonb_array_elements(p_costs)
  loop
    if jsonb_typeof(v_cost) is distinct from 'object' then
      raise exception '成本資料格式錯誤'
        using errcode = '22023';
    end if;

    if jsonb_typeof(v_cost -> 'title') is distinct from 'string'
      or jsonb_typeof(v_cost -> 'amount') is distinct from 'number' then
      raise exception '每筆成本須包含名稱與數字金額'
        using errcode = '22023';
    end if;

    v_title := trim(v_cost ->> 'title');
    v_amount := (v_cost ->> 'amount')::numeric;

    if char_length(v_title) not between 1 and 100 then
      raise exception '成本名稱須為 1 至 100 字'
        using errcode = '22023';
    end if;

    if v_amount < 0
      or v_amount >= 1000000000000
      or v_amount <> round(v_amount, 2) then
      raise exception '成本金額須為非負數，最多兩位小數，且小於一兆'
        using errcode = '22023';
    end if;

    insert into public.vehicle_costs (
      shop_id,
      vehicle_id,
      title,
      amount,
      created_by
    )
    values (
      p_shop_id,
      p_vehicle_id,
      v_title,
      v_amount,
      v_user_id
    );
  end loop;

  if p_expected_price is not null then
    insert into public.vehicle_pricing (
      shop_id,
      vehicle_id,
      expected_price,
      created_by
    )
    values (
      p_shop_id,
      p_vehicle_id,
      p_expected_price,
      v_user_id
    );
  end if;

  return p_vehicle_id;
end;
$$;

revoke all
on function public.create_vehicle_with_finance(
  uuid, uuid, jsonb, jsonb, numeric
)
from public, anon, authenticated;

grant execute
on function public.create_vehicle_with_finance(
  uuid, uuid, jsonb, jsonb, numeric
)
to authenticated;

commit;