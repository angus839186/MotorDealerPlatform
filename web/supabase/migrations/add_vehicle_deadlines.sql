begin;

alter table public.vehicles
  add column insurance_due_on date,
  add column reinstatement_due_on date,
  add column emissions_due_on date;

-- 既有新增車輛權限採欄位授權，需一併開放新欄位
grant insert (
  insurance_due_on,
  reinstatement_due_on,
  emissions_due_on
)
on public.vehicles
to authenticated;

commit;