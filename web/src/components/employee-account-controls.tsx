"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  resetEmployeePassword,
  setEmployeeActive,
} from "@/app/(dashboard)/settings/employees/actions";

type Props = {
  userId: string;
  isActive: boolean;
};

export function EmployeeAccountControls({ userId, isActive }: Props) {
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function handleStatusChange() {
    if (isBusy) return;

    setIsBusy(true);
    setMessage("");

    try {
      const result = await setEmployeeActive(userId, !isActive);
      setMessage(result.message);
    } catch {
      setMessage("狀態更新結果未確認，請重新整理後檢查。");
    } finally {
      setIsBusy(false);
    }
  }

  async function handlePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const password = String(formData.get("password") ?? "");

    setIsBusy(true);
    setMessage("");

    try {
      const result = await resetEmployeePassword(userId, password);
      setMessage(result.message);

      if (result.ok) {
        form.reset();
      }
    } catch {
      setMessage("密碼更新結果未確認，請稍後確認或重新設定。");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium">帳號管理</p>
        <Button
          type="button"
          variant="outline"
          disabled={isBusy}
          onClick={handleStatusChange}
        >
          {isActive ? "停用員工" : "啟用員工"}
        </Button>
      </div>

      <form onSubmit={handlePasswordReset} className="space-y-2">
        <label
          htmlFor={`employee-password-${userId}`}
          className="text-sm font-medium"
        >
          設定新密碼
        </label>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={`employee-password-${userId}`}
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={64}
            disabled={isBusy}
            className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base disabled:opacity-50"
          />
          <Button type="submit" disabled={isBusy}>
            重設密碼
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          密碼為 12～64 字元，更新後請提供給員工。
        </p>
      </form>

      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </div>
  );
}