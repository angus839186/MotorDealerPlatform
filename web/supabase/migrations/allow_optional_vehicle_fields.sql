begin;

alter table public.vehicles
  alter column manufacture_year drop not null,
  alter column displacement_cc drop not null,
  alter column mileage_km drop not null,
  alter column parking_location drop not null,
  alter column condition_description drop not null;

commit;