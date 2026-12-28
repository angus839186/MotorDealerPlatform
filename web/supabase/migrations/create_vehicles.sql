begin;

-- 讓車輛可以同時核對車行、品牌與車型
alter table public.vehicle_models
add constraint vehicle_models_shop_brand_id_unique
unique (shop_id, brand_id, id);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),

  brand_id uuid not null,
  model_id uuid not null,

  license_plate text not null
    check (length(trim(license_plate)) > 0),

  acquired_on date not null,

  parking_location text not null
    check (length(trim(parking_location)) > 0),

  condition_description text not null
    check (length(trim(condition_description)) > 0),

  manufacture_year integer not null
    check (manufacture_year between 1 and 9999),

  displacement_cc numeric not null
    check (displacement_cc >= 0 and displacement_cc < 'Infinity'::numeric),

  mileage_km numeric not null
    check (mileage_km >= 0 and mileage_km < 'Infinity'::numeric),

  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),

  unique (shop_id, id),

  foreign key (shop_id, brand_id)
    references public.vehicle_brands (shop_id, id),

  foreign key (shop_id, brand_id, model_id)
    references public.vehicle_models (shop_id, brand_id, id)
);

create index vehicles_shop_acquired_on_idx
  on public.vehicles (shop_id, acquired_on desc);

create index vehicles_shop_license_plate_idx
  on public.vehicles (shop_id, license_plate);

alter table public.vehicles enable row level security;

revoke all on table public.vehicles
  from public, anon, authenticated;

commit;