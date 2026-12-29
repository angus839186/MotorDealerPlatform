"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  initialName: string;
};

export function ShopNameSettings({ shopId, initialName }: Props) {
  const [name, setName] = useState(initialName);
  const [isSaving, setIsSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || needsReload) return;

    const trimmedName = name.trim();

    if (!trimmedName || Array.from(trimmedName).length > 100) {
      setMessage("請輸入 1～100 字的車行名稱。");
      return;
    }

    if (trimmedName === initialName) {
      setMessage("車行名稱未變更。");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("shops")
        .update({ name: trimmedName })
        .eq("id", shopId)
        .eq("name", initialName)
        .select("id, name")
        .maybeSingle();

      if (error || !data) {
        setNeedsReload(true);
        setMessage(
          "無法確認儲存結果，或名稱已被更新，請重新載入確認。"
        );
        return;
      }

      // 同時更新設定頁與側欄的車行名稱。
      window.location.reload();
    } catch {
      setNeedsReload(true);
      setMessage("無法確認儲存結果，請重新載入確認。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-xl border bg-card p-6">
      <h2 className="text-lg font-semibold">車行資料</h2>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <label htmlFor="shop-name" className="text-sm font-medium">
          車行名稱
        </label>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="shop-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            disabled={isSaving || needsReload}
            className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base"
          />

          <Button
            type="submit"
            disabled={isSaving || needsReload}
            className="min-h-11"
          >
            {isSaving ? "儲存中…" : "儲存名稱"}
          </Button>
        </div>

        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>

        {needsReload && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => window.location.reload()}
          >
            重新載入
          </Button>
        )}
      </form>
    </section>
  );
}