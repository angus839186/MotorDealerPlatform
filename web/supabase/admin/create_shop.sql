do $$
declare
  v_shop_name text := 'MotoStock 測試車行';

  v_members jsonb := $members$
  [
    {
      "email": "angus839186@gmail.com",
      "display_name": "老闆",
      "role": "owner"
    }
  ]
  $members$::jsonb;

  v_shop_id uuid;
  v_user_id uuid;
  v_confirmed_at timestamptz;
  v_member record;
begin
  v_shop_name := trim(coalesce(v_shop_name, ''));

  if char_length(v_shop_name) not between 1 and 100 then
    raise exception '車行名稱必須為 1 至 100 字';
  end if;

  if (
    select count(*)
    from jsonb_array_elements(v_members) as entry(value)
    where entry.value ->> 'role' = 'owner'
  ) <> 1 then
    raise exception '請指定一位老闆';
  end if;

  if exists (
    select 1
    from public.shops
    where lower(trim(name)) = lower(v_shop_name)
  ) then
    raise exception '已有同名車行，請先確認資料，避免重複建立';
  end if;

  insert into public.shops (name, status)
  values (v_shop_name, 'active')
  returning id into v_shop_id;

  for v_member in
    select *
    from jsonb_to_recordset(v_members)
      as input(email text, display_name text, role text)
    order by lower(trim(email))
  loop
    if v_member.role is null
      or v_member.role not in ('owner', 'staff') then
      raise exception '角色只能是 owner 或 staff';
    end if;

    if char_length(trim(coalesce(v_member.display_name, '')))
      not between 1 and 80 then
      raise exception '成員姓名必須為 1 至 80 字';
    end if;

    select id, email_confirmed_at
    into v_user_id, v_confirmed_at
    from auth.users
    where lower(email) = lower(trim(v_member.email))
    for update;

    if not found then
      raise exception '找不到帳號：%', v_member.email;
    end if;

    if v_confirmed_at is null then
      raise exception '帳號尚未確認 Email：%', v_member.email;
    end if;

    if exists (
      select 1
      from public.shop_members
      where user_id = v_user_id
    ) then
      raise exception '帳號已有車行歸屬：%', v_member.email;
    end if;

    insert into public.shop_members (
      shop_id, user_id, role, display_name,
      is_active, can_create_vehicle
    )
    values (
      v_shop_id, v_user_id, v_member.role,
      trim(v_member.display_name), true, false
    );

    if v_member.role = 'staff' then
      insert into public.member_page_permissions (
        shop_id, user_id, page_key, access_level
      )
      select v_shop_id, v_user_id, page_key, 'none'
      from unnest(
        array['basic', 'additional', 'costs', 'pricing', 'photos']
      ) as pages(page_key);
    end if;
  end loop;
end;
$$;