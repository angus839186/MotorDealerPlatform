begin;

-- 同一次查詢取得售價與車輛版本。
-- 沒有設定售價時，仍回傳車輛版本。
create function public.get_vehicle_pricing_snapshot(
  p_shop_id uuid,
  p_vehicle_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'vehicle_id', vehicle.id,
    'expected_price', pricing.expected_price::text,
    'last_edited_at', vehicle.last_edited_at
  )
  from public.vehicles as vehicle
  left join public.vehicle_pricing as pricing
    on pricing.shop_id = vehicle.shop_id
    and pricing.vehicle_id = vehicle.id
  where vehicle.shop_id = p_shop_id
    and vehicle.id = p_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
    and private.has_vehicle_page_access(
      vehicle.shop_id,
      'pricing',
      'view'
    );
$$;

-- 設定或清除預計售價。
-- 傳入 NULL 代表清除；0 則代表售價為零。
create function public.set_vehicle_expected_price(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_expected_price numeric,
  p_expected_last_edited_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_last_edited_at timestamptz;
begin
  v_user_id := (select auth.uid());

  if v_user_id is null
    or not coalesce(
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

  if p_expected_price is not null then
    if p_expected_price < 0
      or p_expected_price >= 1000000000000
      or p_expected_price <> round(p_expected_price, 2) then
      raise exception '預計售價須為非負數，最多兩位小數，且小於一兆'
        using errcode = '22023';
    end if;
  end if;

  -- 先鎖定車輛，讓同一台車的更新依序處理。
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

  -- 其他人已更新過車輛時，停止本次修改。
  if v_last_edited_at is distinct from
    p_expected_last_edited_at then
    return false;
  end if;

  if p_expected_price is null then
    delete from public.vehicle_pricing
    where shop_id = p_shop_id
      and vehicle_id = p_vehicle_id;
  else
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
    )
    on conflict (shop_id, vehicle_id)
    do update
    set expected_price = excluded.expected_price;
  end if;

  -- 觸發既有最近編輯者紀錄。
  -- 售價更新與編輯者更新在同一筆交易內完成。
  update public.vehicles
  set last_edited_at = pg_catalog.statement_timestamp()
  where shop_id = p_shop_id
    and id = p_vehicle_id;

  return true;
end;
$$;

revoke all
on function public.get_vehicle_pricing_snapshot(uuid, uuid)
from public, anon, authenticated;

grant execute
on function public.get_vehicle_pricing_snapshot(uuid, uuid)
to authenticated;

revoke all
on function public.set_vehicle_expected_price(
  uuid, uuid, numeric, timestamptz
)
from public, anon, authenticated;

grant execute
on function public.set_vehicle_expected_price(
  uuid, uuid, numeric, timestamptz
)
to authenticated;

commit;