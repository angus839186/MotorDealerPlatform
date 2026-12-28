begin;

-- 舊帳號暫時不要求填寫，保留目前登入方式
alter table public.shop_members
add column username text;

-- 自訂帳號：3～32 字元，小寫英文字母開頭
-- 其餘可使用小寫英文字母、數字、底線
alter table public.shop_members
add constraint shop_members_username_format_check
check (
  username is null
  or username ~ '^[a-z][a-z0-9_]{2,31}$'
);

-- 全平台唯一；停用的帳號仍保留名稱，避免被重新占用
create unique index shop_members_username_unique_idx
on public.shop_members (username)
where username is not null;

-- 不增加一般使用者直接修改 username 的權限
-- 後續由網站伺服器確認老闆身分後建立帳號

commit;