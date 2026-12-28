begin;

alter table public.shop_members
add column can_create_vehicle boolean not null default false;

-- 只允許更新這個欄位，不開放修改角色或車行歸屬
grant update (can_create_vehicle)
  on public.shop_members
  to authenticated;

create policy shop_members_update_create_vehicle_permission
on public.shop_members
for update
to authenticated
using (
  role = 'staff'
  and private.is_shop_owner(shop_id)
)
with check (
  role = 'staff'
  and private.is_shop_owner(shop_id)
);

commit;