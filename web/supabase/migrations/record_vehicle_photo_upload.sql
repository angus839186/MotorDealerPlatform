begin;

-- 每個 Storage 物件只確認一次，不直接開放前端存取。
create table private.vehicle_photo_upload_receipts (
  storage_object_id uuid primary key,
  shop_id uuid not null,
  vehicle_id uuid not null,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),

  foreign key (shop_id, vehicle_id)
    references public.vehicles (shop_id, id)
);

alter table private.vehicle_photo_upload_receipts
enable row level security;

revoke all
on table private.vehicle_photo_upload_receipts
from public, anon, authenticated;

create or replace function public.record_vehicle_photo_upload(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_file_name text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_object_id uuid;
begin
  v_user_id := (select auth.uid());

  if v_user_id is null
    or not coalesce(
      private.has_vehicle_page_access(
        p_shop_id, 'photos', 'edit'
      ),
      false
    ) then
    raise exception '沒有編輯車輛照片的權限'
      using errcode = '42501';
  end if;

  if p_file_name is null
    or p_file_name !~* (
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-'
      '[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    ) then
    raise exception '照片檔名格式錯誤'
      using errcode = '22023';
  end if;

  -- 與其他車輛修改共用車輛鎖定。
  perform 1
  from public.vehicles as vehicle
  where vehicle.shop_id = p_shop_id
    and vehicle.id = p_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
  for update;

  if not found then
    return false;
  end if;

  -- 確認檔案存在，且由目前登入者上傳。
  select object.id
  into v_object_id
  from storage.objects as object
  where object.bucket_id = 'vehicle-photos'
    and object.name = (
      p_shop_id::text || '/' ||
      p_vehicle_id::text || '/' ||
      p_file_name
    )
    and object.owner_id = v_user_id::text
  for share;

  if not found then
    raise exception '無法確認照片或上傳者'
      using errcode = '42501';
  end if;

  insert into private.vehicle_photo_upload_receipts (
    storage_object_id,
    shop_id,
    vehicle_id,
    recorded_by
  )
  values (
    v_object_id,
    p_shop_id,
    p_vehicle_id,
    v_user_id
  )
  on conflict (storage_object_id) do nothing;

  if found then
    -- 既有 trigger 會填入實際登入者與編輯時間。
    update public.vehicles
    set last_edited_at = pg_catalog.statement_timestamp()
    where shop_id = p_shop_id
      and id = p_vehicle_id;
  end if;

  return true;
end;
$$;

revoke all
on function public.record_vehicle_photo_upload(uuid, uuid, text)
from public, anon, authenticated;

grant execute
on function public.record_vehicle_photo_upload(uuid, uuid, text)
to authenticated;

notify pgrst, 'reload schema';

commit;