import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookieOptions } from "@/lib/supabase/session-cookies";

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error("尚未設定 Supabase 環境變數");
  }
  const userAgent = request.headers.get("user-agent") ?? "";
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(
            name,
            value,
            getSessionCookieOptions(options, value, userAgent)
          );
        });

        Object.entries(headers ?? {}).forEach(([name, value]) => {
          response.headers.set(name, value);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const projectRef = new URL(url).hostname.split(".")[0];
    const sessionCookieName = `sb-${projectRef}-auth-token`;

    // 使用網站時更新保存規則，也將既有 Cookie 轉換成新規則
    request.cookies.getAll().forEach(({ name, value }) => {
      const isSessionCookie =
        name === sessionCookieName ||
        name.startsWith(`${sessionCookieName}.`);

      if (!isSessionCookie || !value) return;

      response.cookies.set(
        name,
        value,
        getSessionCookieOptions(
          { path: "/", sameSite: "lax" },
          value,
          userAgent
        )
      );
    });

    // 帶有登入 Cookie 的回應不能被共用快取
    response.headers.set("Cache-Control", "private, no-store");
  }

  return response;
}

export const config = {
  matcher: ["/", "/inventory/:path*", "/settings/:path*", "/login", "/register"],
};