begin;

-- 僅開放更新基本資料的四個欄位
grant update (
  brand_id,
  model_id,
  license_plate,
  acquired_on
)
on public.vehicles
to authenticated;

-- 老闆，或具備基本資料編輯權限的員工，
-- 才能更新自己車行的車輛
create policy vehicles_update_basic
on public.vehicles
for update
to authenticated
using (
  private.has_vehicle_page_access(
    shop_id,
    'basic',
    'edit'
  )
)
with check (
  private.has_vehicle_page_access(
    shop_id,
    'basic',
    'edit'
  )
);

commit;