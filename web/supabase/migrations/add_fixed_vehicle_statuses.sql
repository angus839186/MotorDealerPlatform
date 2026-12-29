begin;

-- 既有車輛先保留 NULL，不假定原本狀態
alter table public.vehicles
  add column registration_status text
    check (
      registration_status in ('一般', '停止', '報廢', '其他')
    ),
  add column preparation_status text
    check (
      preparation_status in ('未整備', '已整備')
    );

-- 預設值只影響之後新增、未指定這些欄位的資料
alter table public.vehicles
  alter column registration_status set default '一般',
  alter column preparation_status set default '未整備';

grant insert (
  registration_status,
  preparation_status
)
on public.vehicles
to authenticated;

commit;