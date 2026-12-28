begin;

-- 檢查指定分頁的查看／編輯權限
create function private.has_vehicle_page_access(
  p_shop_id uuid,
  p_page_key text,
  p_required_access text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_page_key in ('basic', 'additional', 'costs', 'pricing', 'photos')
    and p_required_access in ('view', 'edit')
    and exists (
      select 1
      from public.shop_members as member
      join public.shops as shop on shop.id = member.shop_id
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
                and permission.page_key = p_page_key
                and (
                  permission.access_level = 'edit'
                  or (
                    permission.access_level = 'view'
                    and p_required_access = 'view'
                  )
                )
            )
          )
        )
    );
$$;

-- 檢查獨立的新增車輛權限
create function private.can_create_vehicle(p_shop_id uuid)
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
    where member.shop_id = p_shop_id
      and member.user_id = (select auth.uid())
      and member.is_active = true
      and shop.status = 'active'
      and (
        member.role = 'owner'
        or (
          member.role = 'staff'
          and member.can_create_vehicle = true
        )
      )
  );
$$;

revoke all on function private.has_vehicle_page_access(uuid, text, text)
  from public, anon, authenticated;

revoke all on function private.can_create_vehicle(uuid)
  from public, anon, authenticated;

grant usage on schema private to authenticated;

grant execute on function private.has_vehicle_page_access(uuid, text, text)
  to authenticated;

grant execute on function private.can_create_vehicle(uuid)
  to authenticated;

grant select on public.vehicles to authenticated;

-- 建檔時間使用資料庫預設值，不由網站指定
grant insert (
  id,
  shop_id,
  brand_id,
  model_id,
  license_plate,
  acquired_on,
  parking_location,
  condition_description,
  manufacture_year,
  displacement_cc,
  mileage_km,
  created_by
)
on public.vehicles to authenticated;

create policy vehicles_select_basic
on public.vehicles
for select
to authenticated
using (
  private.has_vehicle_page_access(shop_id, 'basic', 'view')
);

create policy vehicles_insert
on public.vehicles
for insert
to authenticated
with check (
  private.can_create_vehicle(shop_id)
  and created_by = (select auth.uid())
  and exists (
    select 1
    from public.vehicle_models as model
    join public.vehicle_brands as brand
      on brand.shop_id = model.shop_id
      and brand.id = model.brand_id
    where model.shop_id = vehicles.shop_id
      and model.brand_id = vehicles.brand_id
      and model.id = vehicles.model_id
      and model.is_active = true
      and brand.is_active = true
  )
);

commit;