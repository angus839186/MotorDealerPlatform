"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";

export default function LoginPage() {
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const formData = new FormData(event.currentTarget);
    const account = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    if (
      !account ||
      (!account.includes("@") &&
        !/^[a-z][a-z0-9_]{2,31}$/.test(account.toLowerCase()))
    ) {
      setErrorMessage("請輸入有效的登入帳號或 Email。");
      return;
    }

    const email = account.includes("@")
      ? account
      : `${account.toLowerCase()}@staff.motostock.invalid`;

    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const supabase = createClient();
      const { data, error } =
        await supabase.auth.signInWithPassword({
          email,
          password,
        });

      if (error) {
        setErrorMessage(
          error.code === "email_not_confirmed"
            ? "請先完成 Email 驗證。"
            : "登入失敗，請確認帳號與密碼，或稍後再試。"
        );
        return;
      }
      if (!data.user) {
        setErrorMessage("無法確認登入帳號，請重新登入。");
        return;
      }

      try {
        localStorage.setItem(
          `motostock:last-activity:${data.user.id}`,
          String(Date.now())
        );
      } catch {
        await supabase.auth.signOut({ scope: "local" });
        setErrorMessage(
          "無法保存登入資料，請允許網站儲存資料後再登入。"
        );
        return;
      }
      window.location.replace("/");
    } catch {
      setErrorMessage("目前無法登入，請確認網路後重試。");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-50 px-4 py-8 sm:p-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/50 lg:min-h-[620px] lg:grid-cols-2">
        <aside className="relative hidden flex-col overflow-hidden bg-slate-900 p-10 text-white lg:flex">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-blue-600/25 blur-3xl"
          />

          <div className="relative flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-blue-600 text-xl font-bold">
              M
            </span>
            <span className="text-xl font-semibold tracking-tight">
              MotoStock
            </span>
          </div>

          <div className="relative my-auto py-16">
            <p className="text-sm font-medium tracking-widest text-blue-300">
              機車庫存管理平台
            </p>
            <h2 className="mt-5 text-4xl leading-snug font-semibold">
              管理庫存，
              <br />
              從這裡開始。
            </h2>
            <p className="mt-6 max-w-sm text-base leading-8 text-slate-300">
              整理車輛資料、掌握成本與售價，讓車行日常管理更清楚。
            </p>
          </div>

          <div className="relative flex flex-wrap gap-2">
            {["庫存管理", "成本售價", "期限提醒"].map((label) => (
              <span
                key={label}
                className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-slate-300"
              >
                {label}
              </span>
            ))}
          </div>
        </aside>

        <section className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:py-14">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex size-10 items-center justify-center rounded-xl bg-blue-700 font-bold text-white">
              M
            </span>
            <span className="text-lg font-semibold text-slate-900">
              MotoStock
            </span>
          </div>

          <div>
            <p className="text-sm font-medium text-blue-700">歡迎回來</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              登入 MotoStock
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              使用車行帳號或員工帳號，進入管理後台。
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="email"
                className="text-sm font-medium text-slate-700"
              >
                帳號或 Email
              </label>
              <input
                id="email"
                name="email"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                maxLength={254}
                disabled={isSubmitting}
                placeholder="請輸入帳號或 Email"
                aria-describedby={errorMessage ? "login-error" : undefined}
                className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="password"
                className="text-sm font-medium text-slate-700"
              >
                密碼
              </label>

              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={isSubmitting}
                  placeholder="請輸入密碼"
                  aria-describedby={errorMessage ? "login-error" : undefined}
                  className="min-h-12 w-full rounded-xl border border-slate-200 bg-white pr-14 pl-4 text-base text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60"
                />

                <button
                  type="button"
                  disabled={isSubmitting}
                  aria-label={showPassword ? "隱藏密碼" : "顯示密碼"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="size-5" />
                  ) : (
                    <Eye aria-hidden="true" className="size-5" />
                  )}
                </button>
              </div>
            </div>

            {errorMessage && (
              <p
                id="login-error"
                role="alert"
                className="rounded-xl bg-red-50 px-4 py-3 text-sm leading-6 text-red-700"
              >
                {errorMessage}
              </p>
            )}

            <Button
              type="submit"
              disabled={isSubmitting}
              className="min-h-12 w-full rounded-xl bg-blue-700 text-base font-semibold text-white hover:bg-blue-800"
            >
              {isSubmitting && (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              )}
              {isSubmitting ? "登入中…" : "登入"}
            </Button>
          </form>

          <p className="mt-8 text-center text-xs leading-6 text-slate-500">
            員工帳號請向車行老闆取得。
          </p>
        </section>
      </div>
    </main>
  );
}