begin;

-- 新車行建立時，自動加入預設品牌
create function private.seed_default_vehicle_brands()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.vehicle_brands (shop_id, name)
  select new.id, brand.name
  from (
    values
      ('Yamaha'),
      ('Sym'),
      ('Kymco'),
      ('Vespa'),
      ('PGO')
  ) as brand(name)
  on conflict do nothing;

  return new;
end;
$$;

revoke all
on function private.seed_default_vehicle_brands()
from public, anon, authenticated;

create trigger shops_seed_default_vehicle_brands
after insert on public.shops
for each row
execute function private.seed_default_vehicle_brands();

-- 補齊現有車行缺少的預設品牌
insert into public.vehicle_brands (shop_id, name)
select shop.id, brand.name
from public.shops as shop
cross join (
  values
    ('Yamaha'),
    ('Sym'),
    ('Kymco'),
    ('Vespa'),
    ('PGO')
) as brand(name)
on conflict do nothing;

commit;