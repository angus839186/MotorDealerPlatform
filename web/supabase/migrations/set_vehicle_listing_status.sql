begin;

create or replace function public.set_vehicle_listing_status(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_is_listed boolean,
  p_expected_last_edited_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_listed boolean;
  v_last_edited_at timestamptz;
begin
  -- 確認目前登入者是此有效車行的老闆。
  if not coalesce(
    private.is_shop_owner(p_shop_id),
    false
  ) then
    raise exception '沒有調整上架狀態的權限'
      using errcode = '42501';
  end if;

  if p_vehicle_id is null or p_is_listed is null then
    raise exception '缺少車輛或上架狀態'
      using errcode = '22023';
  end if;

  -- 與基本資料、成本、售價等修改共用車輛鎖定。
  select
    vehicle.is_listed,
    vehicle.last_edited_at
  into
    v_is_listed,
    v_last_edited_at
  from public.vehicles as vehicle
  where vehicle.shop_id = p_shop_id
    and vehicle.id = p_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
  for update;

  if not found then
    return false;
  end if;

  -- 避免用舊畫面覆蓋其他人的更新。
  if v_last_edited_at is distinct from
    p_expected_last_edited_at then
    return false;
  end if;

  -- 狀態沒有變更時，不重複更新編輯者。
  if v_is_listed = p_is_listed then
    return true;
  end if;

  update public.vehicles
  set is_listed = p_is_listed
  where shop_id = p_shop_id
    and id = p_vehicle_id;

  -- 既有 trigger 會記錄實際操作者與編輯時間。
  return true;
end;
$$;

revoke all
on function public.set_vehicle_listing_status(
  uuid, uuid, boolean, timestamptz
)
from public, anon, authenticated;

grant execute
on function public.set_vehicle_listing_status(
  uuid, uuid, boolean, timestamptz
)
to authenticated;

notify pgrst, 'reload schema';

commit;