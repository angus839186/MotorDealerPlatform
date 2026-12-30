begin;

-- 一次取得成本筆數、全部成本總額及車輛版本。
create function public.get_vehicle_cost_summary(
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
    'cost_count', totals.cost_count::text,
    'total_amount', totals.total_amount::text,
    'last_edited_at', vehicle.last_edited_at
  )
  from public.vehicles as vehicle
  cross join lateral (
    select
      count(*) as cost_count,
      coalesce(sum(cost.amount), 0) as total_amount
    from public.vehicle_costs as cost
    where cost.shop_id = vehicle.shop_id
      and cost.vehicle_id = vehicle.id
  ) as totals
  where vehicle.shop_id = p_shop_id
    and vehicle.id = p_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
    and private.has_vehicle_page_access(
      vehicle.shop_id,
      'costs',
      'view'
    );
$$;

-- 替既有車輛追加一筆成本。
create function public.add_vehicle_cost(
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

  -- 與基本資料、售價及刪除操作共用車輛版本。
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

  insert into public.vehicle_costs (
    id,
    shop_id,
    vehicle_id,
    title,
    amount,
    created_by
  )
  values (
    p_cost_id,
    p_shop_id,
    p_vehicle_id,
    v_title,
    p_amount,
    v_user_id
  );

  -- 觸發最近編輯者與時間紀錄。
  update public.vehicles
  set last_edited_at = pg_catalog.statement_timestamp()
  where shop_id = p_shop_id
    and id = p_vehicle_id;

  return true;
end;
$$;

revoke all
on function public.get_vehicle_cost_summary(uuid, uuid)
from public, anon, authenticated;

grant execute
on function public.get_vehicle_cost_summary(uuid, uuid)
to authenticated;

revoke all
on function public.add_vehicle_cost(
  uuid, uuid, uuid, text, numeric, timestamptz
)
from public, anon, authenticated;

grant execute
on function public.add_vehicle_cost(
  uuid, uuid, uuid, text, numeric, timestamptz
)
to authenticated;

commit;