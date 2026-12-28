"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createEmployee } from "@/app/(dashboard)/settings/employees/actions";

export function CreateEmployeeForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const form = event.currentTarget;
    const formData = new FormData(form);

    setIsSubmitting(true);
    setMessage("");

    try {
      const result = await createEmployee(formData);
      setMessage(result.message);

      if (result.ok) {
        form.reset();
      }
    } catch {
      setMessage("建帳結果未確認，請先重新整理人員清單後確認。");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass =
    "min-h-11 w-full rounded-lg border bg-background px-3 text-base disabled:opacity-50";

  return (
    <section className="mt-6 rounded-xl border bg-card p-6">
      <h2 className="text-lg font-semibold">新增員工</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        建立帳號後，請在員工清單設定操作權限。
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="employee-name" className="text-sm font-medium">
              員工名稱
            </label>
            <input
              id="employee-name"
              name="display_name"
              required
              maxLength={80}
              disabled={isSubmitting}
              className={inputClass}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="employee-username" className="text-sm font-medium">
              登入帳號
            </label>
            <input
              id="employee-username"
              name="username"
              required
              minLength={8}
              maxLength={16}
              pattern="[a-zA-Z][a-zA-Z0-9_]{7,15}"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={isSubmitting}
              className={inputClass}
            />
            <p className="text-xs text-muted-foreground">
              帳號為 8～16 字元，全平台唯一，英文不分大小寫，可包含數字及底線。
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="employee-password" className="text-sm font-medium">
            登入密碼
          </label>
          <input
            id="employee-password"
            name="password"
            type="password"
            required
            minLength={8}
            maxLength={12}
            autoComplete="new-password"
            disabled={isSubmitting}
            className={inputClass}
          />
          <p className="text-xs text-muted-foreground">
            請設定 12～64 字元的密碼，並將帳密提供給員工。
          </p>
        </div>

        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}

        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "建立中…" : "建立員工"}
        </Button>
      </form>
    </section>
  );
}