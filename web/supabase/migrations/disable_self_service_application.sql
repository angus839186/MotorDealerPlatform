begin;

-- 人工建立成員也需要顯示名稱
alter table public.shop_members
add column if not exists display_name text not null default '未設定姓名';

-- 如果申請函式已建立，關閉一般帳號的呼叫權限
do $$
begin
  if to_regprocedure('public.apply_for_shop(text,text)') is not null then
    execute '
      revoke all on function public.apply_for_shop(text,text)
      from public, anon, authenticated
    ';
  end if;

  if to_regprocedure('private.apply_for_shop(text,text)') is not null then
    execute '
      revoke all on function private.apply_for_shop(text,text)
      from public, anon, authenticated
    ';
  end if;
end;
$$;

notify pgrst, 'reload schema';

commit;