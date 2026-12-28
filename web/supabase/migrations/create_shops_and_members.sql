begin;

-- 車行
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'suspended')),
  created_at timestamptz not null default now()
);

-- 車行成員
create table public.shop_members (
  shop_id uuid not null references public.shops(id),
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('owner', 'staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id)
);

-- 加速依登入帳號尋找所屬車行
create index shop_members_user_id_idx
  on public.shop_members (user_id);

-- 明確啟用資料列權限
alter table public.shops enable row level security;
alter table public.shop_members enable row level security;

-- 先移除一般 API 角色的資料表權限
revoke all on table public.shops
  from public, anon, authenticated;

revoke all on table public.shop_members
  from public, anon, authenticated;

-- 目前僅開放已登入帳號查詢，實際資料仍受 RLS 限制
grant usage on schema public to authenticated;
grant select on table public.shops to authenticated;
grant select on table public.shop_members to authenticated;

-- 成員只能查到自己的成員紀錄
create policy shop_members_select_self
on public.shop_members
for select
to authenticated
using (
  user_id = (select auth.uid())
);

-- 啟用中的成員可以查到自己所屬車行
create policy shops_select_for_members
on public.shops
for select
to authenticated
using (
  exists (
    select 1
    from public.shop_members as member
    where member.shop_id = shops.id
      and member.user_id = (select auth.uid())
      and member.is_active = true
  )
);

commit;