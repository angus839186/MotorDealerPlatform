begin;

create table private.vehicle_photo_deletion_requests (
  id uuid primary key,
  shop_id uuid not null,
  vehicle_id uuid not null,
  storage_object_id uuid not null,
  storage_version text not null,
  object_name text not null,
  requested_by uuid references auth.users(id) on delete set null,
  requested_at timestamptz not null default now(),
  completed_at timestamptz,

  foreign key (shop_id, vehicle_id)
    references public.vehicles (shop_id, id)
);

alter table private.vehicle_photo_deletion_requests
enable row level security;

revoke all
on table private.vehicle_photo_deletion_requests
from public, anon, authenticated;

create or replace function public.prepare_vehicle_photo_deletion(
  p_request_id uuid,
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_file_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_object_id uuid;
  v_version text;
  v_name text;
  v_request private.vehicle_photo_deletion_requests%rowtype;
begin
  v_user_id := (select auth.uid());

  if v_user_id is null
    or not coalesce(
      private.has_vehicle_page_access(
        p_shop_id, 'photos', 'edit'
      ),
      false
    ) then
    raise exception '沒有刪除車輛照片的權限'
      using errcode = '42501';
  end if;

  if p_request_id is null
    or p_vehicle_id is null
    or p_file_name is null
    or p_file_name !~* (
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-'
      '[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    ) then
    raise exception '刪除請求或照片檔名格式錯誤'
      using errcode = '22023';
  end if;

  v_name :=
    p_shop_id::text || '/' ||
    p_vehicle_id::text || '/' ||
    p_file_name;

  perform 1
  from public.vehicles as vehicle
  where vehicle.shop_id = p_shop_id
    and vehicle.id = p_vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
  for update;

  if not found then
    return null;
  end if;

  -- 重試時取回同一筆請求，即使照片已經刪除。
  select *
  into v_request
  from private.vehicle_photo_deletion_requests as request
  where request.id = p_request_id
    and request.shop_id = p_shop_id
    and request.vehicle_id = p_vehicle_id
    and request.object_name = v_name
    and request.requested_by = v_user_id;

  if not found then
    select object.id, object.version
    into v_object_id, v_version
    from storage.objects as object
    where object.bucket_id = 'vehicle-photos'
      and object.name = v_name
    for share;

    if not found or v_version is null then
      return null;
    end if;

    insert into private.vehicle_photo_deletion_requests (
      id,
      shop_id,
      vehicle_id,
      storage_object_id,
      storage_version,
      object_name,
      requested_by
    )
    values (
      p_request_id,
      p_shop_id,
      p_vehicle_id,
      v_object_id,
      v_version,
      v_name,
      v_user_id
    )
    on conflict (id) do nothing;

    select *
    into v_request
    from private.vehicle_photo_deletion_requests as request
    where request.id = p_request_id
      and request.shop_id = p_shop_id
      and request.vehicle_id = p_vehicle_id
      and request.object_name = v_name
      and request.requested_by = v_user_id;

    if not found then
      return null;
    end if;
  end if;

  return jsonb_build_object(
    'request_id', v_request.id,
    'object_name', v_request.object_name,
    'storage_version', v_request.storage_version,
    'completed', v_request.completed_at is not null
  );
end;
$$;

create or replace function public.confirm_vehicle_photo_deletion(
  p_request_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_request private.vehicle_photo_deletion_requests%rowtype;
begin
  v_user_id := (select auth.uid());

  select *
  into v_request
  from private.vehicle_photo_deletion_requests as request
  where request.id = p_request_id
    and request.requested_by = v_user_id;

  if not found then
    return false;
  end if;

  if not coalesce(
    private.has_vehicle_page_access(
      v_request.shop_id, 'photos', 'edit'
    ),
    false
  ) then
    raise exception '沒有確認照片刪除的權限'
      using errcode = '42501';
  end if;

  if v_request.completed_at is not null then
    return true;
  end if;

  -- 固定先鎖車輛，再鎖請求。
  perform 1
  from public.vehicles as vehicle
  where vehicle.shop_id = v_request.shop_id
    and vehicle.id = v_request.vehicle_id
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
  for update;

  if not found then
    return false;
  end if;

  select *
  into v_request
  from private.vehicle_photo_deletion_requests as request
  where request.id = p_request_id
    and request.requested_by = v_user_id
  for update;

  if not found then
    return false;
  end if;

  if v_request.completed_at is not null then
    return true;
  end if;

  -- 指定版本仍存在，就不能宣告完成。
  if exists (
    select 1
    from storage.objects as object
    where object.bucket_id = 'vehicle-photos'
      and object.name = v_request.object_name
      and object.version = v_request.storage_version
  ) then
    return false;
  end if;

  update public.vehicles
  set last_edited_at = pg_catalog.statement_timestamp()
  where shop_id = v_request.shop_id
    and id = v_request.vehicle_id;

  update private.vehicle_photo_deletion_requests
  set completed_at = pg_catalog.statement_timestamp()
  where id = v_request.id;

  return true;
end;
$$;

revoke all
on function public.prepare_vehicle_photo_deletion(
  uuid, uuid, uuid, text
)
from public, anon, authenticated;

grant execute
on function public.prepare_vehicle_photo_deletion(
  uuid, uuid, uuid, text
)
to authenticated;

revoke all
on function public.confirm_vehicle_photo_deletion(uuid)
from public, anon, authenticated;

grant execute
on function public.confirm_vehicle_photo_deletion(uuid)
to authenticated;

notify pgrst, 'reload schema';

commit;