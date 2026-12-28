begin;

create table public.member_page_permissions (
  shop_id uuid not null,
  user_id uuid not null,
  page_key text not null
    check (page_key in ('basic', 'additional', 'costs', 'pricing', 'photos')),
  access_level text not null default 'none'
    check (access_level in ('none', 'view', 'edit')),

  primary key (shop_id, user_id, page_key),

  foreign key (shop_id, user_id)
    references public.shop_members (shop_id, user_id)
);

alter table public.member_page_permissions
  enable row level security;

revoke all on table public.member_page_permissions
  from public, anon, authenticated;

grant select, insert, update, delete
  on table public.member_page_permissions
  to authenticated;

-- 啟用中的員工可讀取自己的權限
create policy member_page_permissions_select_self
on public.member_page_permissions
for select
to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.shop_members as member
    join public.shops as shop on shop.id = member.shop_id
    where member.shop_id = member_page_permissions.shop_id
      and member.user_id = (select auth.uid())
      and member.is_active = true
      and shop.status = 'active'
  )
);

-- 啟用中的老闆可管理自己車行的權限資料
create policy member_page_permissions_manage_owner
on public.member_page_permissions
for all
to authenticated
using (
  exists (
    select 1
    from public.shop_members as member
    join public.shops as shop on shop.id = member.shop_id
    where member.shop_id = member_page_permissions.shop_id
      and member.user_id = (select auth.uid())
      and member.role = 'owner'
      and member.is_active = true
      and shop.status = 'active'
  )
)
with check (
  exists (
    select 1
    from public.shop_members as member
    join public.shops as shop on shop.id = member.shop_id
    where member.shop_id = member_page_permissions.shop_id
      and member.user_id = (select auth.uid())
      and member.role = 'owner'
      and member.is_active = true
      and shop.status = 'active'
  )
);

commit;