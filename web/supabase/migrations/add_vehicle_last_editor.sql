begin;

-- 舊資料保留 NULL，不推測過去由誰編輯
alter table public.vehicles
  add column last_edited_by uuid references auth.users(id),
  add column last_edited_at timestamptz;

-- 由資料庫記錄實際登入者，不接受前端指定
create function private.record_vehicle_last_editor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.last_edited_by := (select auth.uid());
  new.last_edited_at := pg_catalog.statement_timestamp();
  return new;
end;
$$;

revoke all
on function private.record_vehicle_last_editor()
from public, anon, authenticated;

grant execute
on function private.record_vehicle_last_editor()
to authenticated;

create trigger vehicles_record_last_editor
before insert or update on public.vehicles
for each row
execute function private.record_vehicle_last_editor();

-- 僅回傳有基本資料查看權限的車輛之編輯者名稱
create function public.get_vehicle_last_editors(
  p_vehicle_ids uuid[]
)
returns table (
  vehicle_id uuid,
  editor_name text,
  last_edited_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    vehicle.id,
    case
      when vehicle.last_edited_at is null then '未紀錄'
      when vehicle.last_edited_by is null then '系統操作'
      when member.username is not null then
        coalesce(
          nullif(trim(member.display_name), ''),
          '使用者'
        ) || '（' || member.username || '）'
      else
        coalesce(
          nullif(trim(member.display_name), ''),
          '使用者'
        )
    end,
    vehicle.last_edited_at
  from public.vehicles as vehicle
  left join public.shop_members as member
    on member.shop_id = vehicle.shop_id
    and member.user_id = vehicle.last_edited_by
  where vehicle.id = any(p_vehicle_ids)
    and coalesce(cardinality(p_vehicle_ids), 0) between 1 and 100
    and private.has_vehicle_page_access(
      vehicle.shop_id, 'basic', 'view'
    );
$$;

revoke all
on function public.get_vehicle_last_editors(uuid[])
from public, anon, authenticated;

grant execute
on function public.get_vehicle_last_editors(uuid[])
to authenticated;

commit;