begin;

create function public.update_vehicle_sale_status(
  p_shop_id uuid,
  p_sale_id uuid,
  p_target_status text,
  p_expected_version bigint
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_vehicle_id uuid;
  v_sale public.vehicle_sales%rowtype;
begin
  v_user_id := (select auth.uid());

  if v_user_id is null
    or not coalesce(
      private.has_sales_access(p_shop_id, 'edit'),
      false
    ) then
    raise exception '沒有修改銷售狀態的權限'
      using errcode = '42501';
  end if;

  if p_sale_id is null
    or p_target_status is null
    or p_target_status not in ('delivered', 'cancelled')
    or p_expected_version is null
    or p_expected_version < 1 then
    raise exception '銷售狀態參數無效'
      using errcode = '22023';
  end if;

  select sale.vehicle_id
  into v_vehicle_id
  from public.vehicle_sales as sale
  where sale.shop_id = p_shop_id
    and sale.id = p_sale_id;

  if not found then
    return false;
  end if;

  -- 與登記成交相同：先鎖車輛，再鎖成交紀錄。
  perform 1
  from public.vehicles as vehicle
  where vehicle.shop_id = p_shop_id
    and vehicle.id = v_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
  for update;

  if not found then
    return false;
  end if;

  select sale.*
  into v_sale
  from public.vehicle_sales as sale
  where sale.shop_id = p_shop_id
    and sale.id = p_sale_id
  for update;

  if not found then
    return false;
  end if;

  -- 相同操作者重送同一次已完成操作，不再重複更新。
  if v_sale.status = p_target_status
    and v_sale.version = p_expected_version + 1
    and v_sale.last_edited_by = v_user_id then
    return true;
  end if;

  if v_sale.version <> p_expected_version then
    return false;
  end if;

  -- 只有未交車能確認交車或取消成交。
  if v_sale.status <> 'pending' then
    return false;
  end if;

  update public.vehicle_sales
  set
    status = p_target_status,

    delivered_at = case
      when p_target_status = 'delivered'
        then pg_catalog.statement_timestamp()
      else null
    end,

    delivered_by = case
      when p_target_status = 'delivered'
        then v_user_id
      else null
    end,

    cancelled_at = case
      when p_target_status = 'cancelled'
        then pg_catalog.statement_timestamp()
      else null
    end,

    cancelled_by = case
      when p_target_status = 'cancelled'
        then v_user_id
      else null
    end,

    last_edited_at = pg_catalog.statement_timestamp(),
    last_edited_by = v_user_id,
    version = version + 1

  where shop_id = p_shop_id
    and id = p_sale_id;

  -- 取消後恢復未上架；交車也維持未上架。
  -- 車輛 trigger 同步記錄最近編輯者。
  update public.vehicles
  set is_listed = false
  where shop_id = p_shop_id
    and id = v_vehicle_id;

  return true;
end;
$$;

revoke all
on function public.update_vehicle_sale_status(
  uuid, uuid, text, bigint
)
from public, anon, authenticated;

grant execute
on function public.update_vehicle_sale_status(
  uuid, uuid, text, bigint
)
to authenticated;

notify pgrst, 'reload schema';

commit;