begin;

create function public.update_vehicle_cost(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_cost_id uuid,
  p_title text,
  p_amount numeric,
  p_expected_last_edited_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_title text;
  v_last_edited_at timestamptz;
begin
  v_user_id := (select auth.uid());
  v_title := trim(p_title);

  if v_user_id is null
    or not coalesce(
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

  if p_cost_id is null then
    raise exception '缺少成本 ID'
      using errcode = '22023';
  end if;

  if v_title is null
    or char_length(v_title) not between 1 and 100 then
    raise exception '成本名稱須為 1 至 100 字'
      using errcode = '22023';
  end if;

  if p_amount is null
    or p_amount < 0
    or p_amount >= 1000000000000
    or p_amount <> round(p_amount, 2) then
    raise exception '成本金額須為非負數，最多兩位小數，且小於一兆'
      using errcode = '22023';
  end if;

  -- 與其他車輛修改共用鎖定及版本檢查。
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

  -- 同時核對成本、車輛與車行歸屬。
  update public.vehicle_costs
  set
    title = v_title,
    amount = p_amount
  where id = p_cost_id
    and shop_id = p_shop_id
    and vehicle_id = p_vehicle_id;

  if not found then
    return false;
  end if;

  -- 更新車輛最近編輯者及時間。
  update public.vehicles
  set last_edited_at = pg_catalog.statement_timestamp()
  where shop_id = p_shop_id
    and id = p_vehicle_id;

  return true;
end;
$$;

revoke all
on function public.update_vehicle_cost(
  uuid, uuid, uuid, text, numeric, timestamptz
)
from public, anon, authenticated;

grant execute
on function public.update_vehicle_cost(
  uuid, uuid, uuid, text, numeric, timestamptz
)
to authenticated;

commit;