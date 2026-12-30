begin;

-- 移除整張表的讀取授權。
revoke select
on table public.vehicles
from public, anon, authenticated;

-- 一併移除可能存在的選填欄位個別授權。
revoke select (
  manufacture_year,
  displacement_cc,
  mileage_km,
  parking_location,
  condition_description,
  registration_status,
  insurance_due_on,
  reinstatement_due_on,
  emissions_due_on
)
on table public.vehicles
from public, anon, authenticated;

-- 原始表只保留目前頁面需要的基本資料與系統欄位。
-- 車行歸屬與基本資料查看權限仍由既有 RLS 檢查。
grant select (
  id,
  shop_id,
  brand_id,
  model_id,
  license_plate,
  acquired_on,
  created_by,
  created_at,
  last_edited_by,
  last_edited_at,
  is_listed
)
on table public.vehicles
to authenticated;

notify pgrst, 'reload schema';

commit;