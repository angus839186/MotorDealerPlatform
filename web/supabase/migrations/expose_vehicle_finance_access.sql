begin;

create function public.can_view_vehicle_finance(
  p_shop_id uuid,
  p_vehicle_id uuid,
  p_page_key text
)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.can_view_vehicle_finance(
    p_shop_id,
    p_vehicle_id,
    p_page_key
  );
$$;

revoke all
on function public.can_view_vehicle_finance(uuid, uuid, text)
from public, anon, authenticated;

grant execute
on function public.can_view_vehicle_finance(uuid, uuid, text)
to authenticated;

commit;