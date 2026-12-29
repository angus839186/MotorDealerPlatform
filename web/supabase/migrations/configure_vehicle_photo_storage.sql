begin;

create function private.can_access_vehicle_photo(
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
    );
end;
$$;

revoke all
on function private.can_access_vehicle_photo(text, text)
from public, anon, authenticated;

grant usage on schema private to authenticated;

grant execute
on function private.can_access_vehicle_photo(text, text)
to authenticated;

create policy vehicle_photos_select
on storage.objects
for select
to authenticated
using (
  bucket_id = 'vehicle-photos'
  and private.can_access_vehicle_photo(name, 'view')
);

create policy vehicle_photos_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'vehicle-photos'
  and private.can_access_vehicle_photo(name, 'edit')
);

create policy vehicle_photos_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'vehicle-photos'
  and private.can_access_vehicle_photo(name, 'edit')
);

commit;