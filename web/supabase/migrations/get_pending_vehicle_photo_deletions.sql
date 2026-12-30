begin;

create or replace function public.get_pending_vehicle_photo_deletions(
  p_shop_id uuid,
  p_vehicle_id uuid
)
returns table (
  request_id uuid,
  file_name text,
  requested_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not coalesce(
      private.has_vehicle_page_access(
        p_shop_id, 'photos', 'edit'
      ),
      false
    ) then
    raise exception '沒有讀取照片刪除請求的權限'
      using errcode = '42501';
  end if;

  return query
  select
    request.id,
    pg_catalog.split_part(request.object_name, '/', 3),
    request.requested_at
  from private.vehicle_photo_deletion_requests as request
  inner join public.vehicles as vehicle
    on vehicle.shop_id = request.shop_id
    and vehicle.id = request.vehicle_id
  where request.shop_id = p_shop_id
    and request.vehicle_id = p_vehicle_id
    and request.requested_by = (select auth.uid())
    and request.completed_at is null
    and vehicle.deleted_at is null
    and vehicle.deleted_by is null
  order by request.requested_at asc, request.id asc
  limit 20;
end;
$$;

revoke all
on function public.get_pending_vehicle_photo_deletions(uuid, uuid)
from public, anon, authenticated;

grant execute
on function public.get_pending_vehicle_photo_deletions(uuid, uuid)
to authenticated;

notify pgrst, 'reload schema';

commit;