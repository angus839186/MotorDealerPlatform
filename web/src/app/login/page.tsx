"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        setErrorMessage(
          error.code === "email_not_confirmed"
            ? "請先完成 Email 驗證。"
            : "登入失敗，請確認帳號與密碼，或稍後再試。"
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
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <section className="w-full max-w-md rounded-xl border bg-card p-6 shadow-sm sm:p-8">
        <p className="text-sm font-medium text-muted-foreground">MotoStock</p>
        <h1 className="mt-2 text-2xl font-bold">登入機車庫存管理平台</h1>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="space-y-2">
            <label htmlFor="email" className="text-sm font-medium">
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
              className="min-h-11 w-full rounded-lg border bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-ring"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium">密碼</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={isSubmitting}
              className="min-h-11 w-full rounded-lg border bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-ring"
            />
          </div>

          {errorMessage && (
            <p role="alert" className="text-sm text-destructive">{errorMessage}</p>
          )}

          <Button type="submit" disabled={isSubmitting} className="min-h-11 w-full">
            {isSubmitting ? "登入中…" : "登入"}
          </Button>
        </form>
      </section>
    </main>
  );
}