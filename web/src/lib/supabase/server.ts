import "server-only";
import { io } from "next/cache";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { getSessionCookieOptions } from "@/lib/supabase/session-cookies";

export async function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error("尚未設定 Supabase 環境變數");
  }
  await io();
  const cookieStore = await cookies();
  const userAgent = (await headers()).get("user-agent") ?? "";

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(
              name,
              value,
              getSessionCookieOptions(options, value, userAgent)
            );
          });
        } catch {
          // Server Component 無法寫入 Cookie，由 Proxy 負責更新。
        }
      },
    },
  });
}