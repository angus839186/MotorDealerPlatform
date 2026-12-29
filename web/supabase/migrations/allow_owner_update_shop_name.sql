begin;

-- 僅開放名稱欄位，不開放修改車行狀態。
grant update (name)
on public.shops
to authenticated;

create policy shops_update_name_owner
on public.shops
for update
to authenticated
using (
  private.is_shop_owner(id)
)
with check (
  private.is_shop_owner(id)
  and char_length(trim(name)) between 1 and 100
);

commit;