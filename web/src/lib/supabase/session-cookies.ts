import type { CookieOptions } from "@supabase/ssr";

const SESSION_COOKIE_MAX_AGE = 3 * 24 * 60 * 60;

export function getSessionCookieOptions(
  options: CookieOptions,
  value: string,
  userAgent: string
): CookieOptions {
  // 保留現有呼叫介面，所有裝置改用相同規則。
  void userAgent;

  // 保留 Supabase 清除 Cookie 的行為。
  if (
    !value ||
    (options.maxAge !== undefined && options.maxAge <= 0)
  ) {
    return options;
  }

  const result: CookieOptions = {
    ...options,
    secure:
      options.secure ?? process.env.NODE_ENV === "production",
    maxAge: SESSION_COOKIE_MAX_AGE,
  };

  delete result.expires;

  return result;
}