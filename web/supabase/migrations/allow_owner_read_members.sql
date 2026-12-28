begin;

create schema if not exists private;

-- 僅判斷目前登入者是否為指定車行的有效老闆
create function private.is_shop_owner(target_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shop_members as member
    join public.shops as shop on shop.id = member.shop_id
    where member.shop_id = target_shop_id
      and member.user_id = (select auth.uid())
      and member.role = 'owner'
      and member.is_active = true
      and shop.status = 'active'
  );
$$;

revoke all on function private.is_shop_owner(uuid)
  from public, anon, authenticated;

grant usage on schema private to authenticated;

grant execute on function private.is_shop_owner(uuid)
  to authenticated;

-- 保留原本查詢自己資料的規則，另外增加老闆讀取權限
create policy shop_members_select_for_owner
on public.shop_members
for select
to authenticated
using (
  private.is_shop_owner(shop_id)
);

commit;