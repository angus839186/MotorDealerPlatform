begin;

alter table public.shop_members
add column if not exists display_name text not null default '未設定姓名';

-- 實際建立申請的受控函式
create function private.apply_for_shop(
  p_shop_name text,
  p_owner_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_shop_name text := trim(coalesce(p_shop_name, ''));
  v_owner_name text := trim(coalesce(p_owner_name, ''));
  v_email_confirmed_at timestamptz;
  v_shop_id uuid;
begin
  if v_user_id is null then
    raise exception '請先登入';
  end if;

  if char_length(v_shop_name) not between 1 and 100 then
    raise exception '車行名稱必須為 1 至 100 字';
  end if;

  if char_length(v_owner_name) not between 1 and 80 then
    raise exception '申請人姓名必須為 1 至 80 字';
  end if;

  -- 鎖定目前帳號，避免同時送出兩次申請
  select email_confirmed_at into v_email_confirmed_at
  from auth.users
  where id = v_user_id
  for update;

  if not found then
    raise exception '找不到登入帳號';
  end if;

  if v_email_confirmed_at is null then
    raise exception '請先完成 Email 驗證';
  end if;

  if exists (
    select 1
    from public.shop_members
    where user_id = v_user_id
  ) then
    raise exception '此帳號已有車行歸屬，請先確認申請或成員狀態';
  end if;

  insert into public.shops (name, status)
  values (v_shop_name, 'pending')
  returning id into v_shop_id;

  insert into public.shop_members (
    shop_id,
    user_id,
    role,
    is_active,
    display_name,
    can_create_vehicle
  )
  values (
    v_shop_id,
    v_user_id,
    'owner',
    true,
    v_owner_name,
    false
  );

  return v_shop_id;
end;
$$;

revoke all on function private.apply_for_shop(text, text)
  from public, anon, authenticated;

grant usage on schema private to authenticated;

grant execute on function private.apply_for_shop(text, text)
  to authenticated;

-- 網站透過此 RPC 入口呼叫
create function public.apply_for_shop(
  p_shop_name text,
  p_owner_name text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.apply_for_shop(p_shop_name, p_owner_name);
$$;

revoke all on function public.apply_for_shop(text, text)
  from public, anon, authenticated;

grant execute on function public.apply_for_shop(text, text)
  to authenticated;

notify pgrst, 'reload schema';

commit;