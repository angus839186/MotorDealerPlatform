begin;

create or replace function private.has_vehicle_page_access(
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
    p_page_key in (
      'basic', 'additional', 'photos', 'costs', 'pricing'
    )
    and p_required_access in ('view', 'edit')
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
            and (
              select
                count(*) = (
                  case
                    when p_page_key in (
                      'basic', 'additional', 'photos'
                    ) then 3
                    else 1
                  end
                )
                and coalesce(
                  bool_and(
                    permission.access_level = 'edit'
                    or (
                      p_required_access = 'view'
                      and permission.access_level = 'view'
                    )
                  ),
                  false
                )
              from public.member_page_permissions as permission
              where permission.shop_id = member.shop_id
                and permission.user_id = member.user_id
                and permission.page_key = any (
                  case
                    when p_page_key in (
                      'basic', 'additional', 'photos'
                    ) then array[
                      'basic', 'additional', 'photos'
                    ]::text[]
                    else array[p_page_key]::text[]
                  end
                )
            )
          )
        )
    );
$$;

-- 新增車輛仍保留原有獨立開關，
-- 員工同時需要概況可編輯權限。
create or replace function private.can_create_vehicle(
  p_shop_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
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
          and member.can_create_vehicle = true
          and private.has_vehicle_page_access(
            p_shop_id, 'basic', 'edit'
          )
        )
      )
  );
$$;

revoke all
on function private.has_vehicle_page_access(uuid, text, text)
from public, anon, authenticated;

grant execute
on function private.has_vehicle_page_access(uuid, text, text)
to authenticated;

revoke all
on function private.can_create_vehicle(uuid)
from public, anon, authenticated;

grant execute
on function private.can_create_vehicle(uuid)
to authenticated;

notify pgrst, 'reload schema';

commit;