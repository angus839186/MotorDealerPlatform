begin;

grant usage on schema public to service_role;

-- 查詢帳號是否重複，以及確認員工資料
grant select
on public.shop_members
to service_role;

-- 由伺服器建立員工成員紀錄
grant insert (
  shop_id,
  user_id,
  role,
  display_name,
  username,
  is_active,
  can_create_vehicle
)
on public.shop_members
to service_role;

-- 由伺服器啟用／停用員工
grant update (is_active)
on public.shop_members
to service_role;

commit;