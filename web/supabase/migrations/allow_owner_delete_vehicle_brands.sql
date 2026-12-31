begin;

-- 沿用既有 RLS：只有該車行老闆能刪除。
grant delete
on table public.vehicle_brands
to authenticated;

notify pgrst, 'reload schema';

commit;