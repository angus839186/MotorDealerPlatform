import type { CookieOptions } from "@supabase/ssr";

const MOBILE_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

export function getSessionCookieOptions(
  options: CookieOptions,
  value: string,
  userAgent: string
): CookieOptions {
  // 保留 Supabase 清除 Cookie 的行為
  if (!value || (options.maxAge !== undefined && options.maxAge <= 0)) {
    return options;
  }

  const result: CookieOptions = {
    ...options,
    secure: options.secure ?? process.env.NODE_ENV === "production",
  };

  delete result.expires;

  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);

  if (isMobile) {
    result.maxAge = MOBILE_COOKIE_MAX_AGE;
  } else {
    delete result.maxAge;
  }

  return result;
}