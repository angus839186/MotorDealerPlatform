begin;

create function public.register_vehicle_sale(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_sale_id uuid,
  p_sold_on date,
  p_actual_price numeric,
  p_expected_last_edited_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_vehicle public.vehicles%rowtype;
  v_existing public.vehicle_sales%rowtype;
begin
  v_user_id := (select auth.uid());

  if v_user_id is null
    or not coalesce(
      private.has_sales_access(p_shop_id, 'edit'),
      false
    ) then
    raise exception '沒有登記成交的權限'
      using errcode = '42501';
  end if;

  if p_vehicle_id is null
    or p_sale_id is null
    or p_sold_on is null
    or p_actual_price is null then
    raise exception '缺少成交必要資料'
      using errcode = '22023';
  end if;

  if p_actual_price < 0
    or p_actual_price >= 1000000000000
    or scale(p_actual_price) > 2 then
    raise exception '成交價須為非負數、最多兩位小數，且小於一兆'
      using errcode = '22023';
  end if;

  if p_sold_on >
    (pg_catalog.statement_timestamp()
      at time zone 'Asia/Taipei')::date then
    raise exception '成交日不可晚於今天'
      using errcode = '22023';
  end if;

  -- 同一台車的操作依序執行，避免同時成交兩次。
  select vehicle.*
  into v_vehicle
  from public.vehicles as vehicle
  where vehicle.shop_id = p_shop_id
    and vehicle.id = p_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
  for update;

  if not found then
    raise exception '車輛不存在或已刪除'
      using errcode = '22023';
  end if;

  -- 前端重試沿用相同 sale_id。
  -- 僅相同操作者及相同內容可視為同一次請求。
  select sale.*
  into v_existing
  from public.vehicle_sales as sale
  where sale.id = p_sale_id;

  if found then
    if v_existing.shop_id = p_shop_id
      and v_existing.vehicle_id = p_vehicle_id
      and v_existing.created_by = v_user_id
      and v_existing.sold_on = p_sold_on
      and v_existing.actual_price = p_actual_price
      and v_existing.status in ('pending', 'delivered') then
      return v_existing.id;
    end if;

    raise exception '成交請求已被使用，請重新載入確認'
      using errcode = '40001';
  end if;

  if v_vehicle.last_edited_at is distinct from
    p_expected_last_edited_at then
    raise exception '車輛已被更新，請重新載入後再成交'
      using errcode = '40001';
  end if;

  if p_sold_on < v_vehicle.acquired_on then
    raise exception '成交日不可早於收購日'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.vehicle_sales as sale
    where sale.shop_id = p_shop_id
      and sale.vehicle_id = p_vehicle_id
      and sale.status in ('pending', 'delivered')
  ) then
    raise exception '此車輛已有有效成交紀錄'
      using errcode = '23505';
  end if;

  insert into public.vehicle_sales (
    id,
    shop_id,
    vehicle_id,
    sold_on,
    actual_price,
    status,
    created_by,
    last_edited_by
  )
  values (
    p_sale_id,
    p_shop_id,
    p_vehicle_id,
    p_sold_on,
    p_actual_price,
    'pending',
    v_user_id,
    v_user_id
  );

  -- 與成交紀錄在同一筆交易中完成。
  -- 既有車輛 trigger 會記錄編輯者與時間。
  update public.vehicles
  set is_listed = false
  where shop_id = p_shop_id
    and id = p_vehicle_id;

  return p_sale_id;
end;
$$;

revoke all
on function public.register_vehicle_sale(
  uuid, uuid, uuid, date, numeric, timestamptz
)
from public, anon, authenticated;

grant execute
on function public.register_vehicle_sale(
  uuid, uuid, uuid, date, numeric, timestamptz
)
to authenticated;

notify pgrst, 'reload schema';

commit;