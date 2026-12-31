begin;

-- 在既有員工權限中增加獨立的 sales 項目。
alter table public.member_page_permissions
  drop constraint member_page_permissions_page_key_check;

alter table public.member_page_permissions
  add constraint member_page_permissions_page_key_check
  check (
    page_key in (
      'basic',
      'additional',
      'costs',
      'pricing',
      'photos',
      'sales'
    )
  );

-- 銷售權限獨立判斷，不改動既有概況、成本及售價權限。
create function private.has_sales_access(
  p_shop_id uuid,
  p_required_access text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_required_access in ('view', 'edit')
    and exists (
      select 1
      from public.shop_members as member
      join public.shops as shop
        on shop.id = member.shop_id
      where member.shop_id = p_shop_id
        and member.user_id = (select auth.uid())
        and member.is_active = true
        and shop.status = 'active'
        and (
          member.role = 'owner'
          or (
            member.role = 'staff'
            and exists (
              select 1
              from public.member_page_permissions as permission
              where permission.shop_id = member.shop_id
                and permission.user_id = member.user_id
                and permission.page_key = 'sales'
                and (
                  permission.access_level = 'edit'
                  or (
                    p_required_access = 'view'
                    and permission.access_level = 'view'
                  )
                )
            )
          )
        )
    );
$$;

revoke all
on function private.has_sales_access(uuid, text)
from public, anon, authenticated;

grant execute
on function private.has_sales_access(uuid, text)
to authenticated;

create table public.vehicle_sales (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  vehicle_id uuid not null,

  sold_on date not null,

  actual_price numeric not null
    check (
      actual_price >= 0
      and actual_price < 1000000000000
      and scale(actual_price) <= 2
    ),

  status text not null default 'pending'
    check (status in ('pending', 'delivered', 'cancelled')),

  delivered_at timestamptz,
  delivered_by uuid references auth.users(id),

  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id),

  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id),

  last_edited_at timestamptz not null default now(),
  last_edited_by uuid not null references auth.users(id),

  -- 後續修改時核對版本，避免多人覆蓋。
  version bigint not null default 1
    check (version > 0),

  unique (shop_id, id),

  foreign key (shop_id, vehicle_id)
    references public.vehicles (shop_id, id),

  constraint vehicle_sales_status_fields_check
    check (
      (
        status = 'pending'
        and delivered_at is null
        and delivered_by is null
        and cancelled_at is null
        and cancelled_by is null
      )
      or (
        status = 'delivered'
        and delivered_at is not null
        and delivered_by is not null
        and cancelled_at is null
        and cancelled_by is null
      )
      or (
        status = 'cancelled'
        and cancelled_at is not null
        and cancelled_by is not null
        and delivered_at is null
        and delivered_by is null
      )
    )
);

-- 同一台車只能有一筆未取消的成交。
-- 取消後可重新成交，舊紀錄仍保留。
create unique index vehicle_sales_one_active_per_vehicle
on public.vehicle_sales (shop_id, vehicle_id)
where status in ('pending', 'delivered');

create index vehicle_sales_shop_status_sold_idx
on public.vehicle_sales (
  shop_id,
  status,
  sold_on desc,
  id
);

create index vehicle_sales_shop_price_idx
on public.vehicle_sales (
  shop_id,
  actual_price,
  id
);

alter table public.vehicle_sales
  enable row level security;

revoke all
on table public.vehicle_sales
from public, anon, authenticated;

-- 目前只開放依權限讀取。
-- 建立成交、交車、取消成交將透過後續 RPC 操作。
grant select
on table public.vehicle_sales
to authenticated;

create policy vehicle_sales_select_authorized
on public.vehicle_sales
for select
to authenticated
using (
  private.has_sales_access(shop_id, 'view')
);

notify pgrst, 'reload schema';

commit;