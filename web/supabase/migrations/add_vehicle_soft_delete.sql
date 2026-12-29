begin;

-- 保留車輛資料，另行記錄刪除時間與操作者。
alter table public.vehicles
  add column deleted_at timestamptz,
  add column deleted_by uuid references auth.users(id);

-- 限制性規則會與既有權限規則同時成立。
-- 一般 API 無法查看或修改已刪除車輛。
create policy vehicles_active_only
on public.vehicles
as restrictive
for all
to authenticated
using (
  deleted_at is null
  and deleted_by is null
)
with check (
  deleted_at is null
  and deleted_by is null
);

-- 僅透過此函式進行軟刪除。
-- 不開放前端直接修改刪除欄位。
create function public.soft_delete_vehicle(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_expected_last_edited_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.vehicles as vehicle
  set
    deleted_at = pg_catalog.statement_timestamp(),
    deleted_by = (select auth.uid())
  where vehicle.shop_id = p_shop_id
    and vehicle.id = p_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
    and private.is_shop_owner(vehicle.shop_id)
    and vehicle.last_edited_at is not distinct from
      p_expected_last_edited_at;

  return found;
end;
$$;

revoke all
on function public.soft_delete_vehicle(uuid, uuid, timestamptz)
from public, anon, authenticated;

grant execute
on function public.soft_delete_vehicle(uuid, uuid, timestamptz)
to authenticated;

-- 照片權限也必須確認車輛尚未刪除。
-- 保留既有路徑格式與分頁權限檢查。
create or replace function private.can_access_vehicle_photo(
  p_name text,
  p_required_access text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts text[];
  v_uuid_pattern text :=
    '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_shop_id uuid;
  v_vehicle_id uuid;
begin
  v_parts := string_to_array(p_name, '/');

  if array_length(v_parts, 1) is distinct from 3 then
    return false;
  end if;

  if not (v_parts[1] ~* v_uuid_pattern)
    or not (v_parts[2] ~* v_uuid_pattern)
    or length(v_parts[3]) = 0 then
    return false;
  end if;

  v_shop_id := v_parts[1]::uuid;
  v_vehicle_id := v_parts[2]::uuid;

  return
    private.has_vehicle_page_access(
      v_shop_id, 'photos', p_required_access
    )
    and exists (
      select 1
      from public.vehicles as vehicle
      where vehicle.shop_id = v_shop_id
        and vehicle.id = v_vehicle_id
        and vehicle.deleted_at is null
        and vehicle.deleted_by is null
    );
end;
$$;

commit;