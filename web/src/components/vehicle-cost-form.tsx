"use client";

import { useRef, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  vehicleId: string;
  lastEditedAt: string | null;
  successHref: string;
};

export function VehicleCostForm({
  shopId,
  vehicleId,
  lastEditedAt,
  successHref,
}: Props) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");

  const saveLock = useRef(false);
  const costId = useRef<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveLock.current || needsReload) return;

    const trimmedTitle = title.trim();
    const amountText = amount.trim();

    if (
      !trimmedTitle ||
      Array.from(trimmedTitle).length > 100
    ) {
      setMessage("成本名稱須為 1～100 字。");
      return;
    }

    if (
      !/^\d{1,12}(\.\d{1,2})?$/.test(amountText) ||
      Number(amountText) >= 1000000000000
    ) {
      setMessage("金額須為非負數，最多兩位小數，且小於一兆。");
      return;
    }

    saveLock.current = true;
    setIsSaving(true);
    setMessage("");

    try {
      // 同一次送出使用固定 ID，避免重複建立成本。
      if (costId.current === null) {
        costId.current = crypto.randomUUID();
      }

      const supabase = createClient();
      const { data, error } = await supabase.rpc(
        "add_vehicle_cost",
        {
          p_shop_id: shopId,
          p_vehicle_id: vehicleId,
          p_cost_id: costId.current,
          p_title: trimmedTitle,
          p_amount: amountText,
          p_expected_last_edited_at: lastEditedAt,
        }
      );

      if (error || data !== true) {
        setNeedsReload(true);
        setMessage(
          error?.code === "42501"
            ? "目前沒有成本編輯權限，請重新載入確認。"
            : error?.code === "23505"
              ? "此筆成本可能已新增，請重新載入確認。"
              : error
                ? "無法確認儲存結果，請重新載入確認。"
                : "車輛可能已被更新或刪除，請重新載入後再操作。"
        );
        return;
      }

      window.location.assign(successHref);
    } catch {
      setNeedsReload(true);
      setMessage("無法確認儲存結果，請重新載入確認。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 border-t pt-6">
      <h3 className="text-lg font-semibold">追加成本</h3>

      <fieldset
        disabled={isSaving || needsReload}
        className="mt-4 grid gap-4 sm:grid-cols-2"
      >
        <legend className="sr-only">追加車輛成本</legend>

        <div className="space-y-2">
          <label htmlFor="new-cost-title" className="text-sm font-medium">
            成本名稱
          </label>
          <input
            id="new-cost-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            maxLength={100}
            placeholder="例如：維修費、運送費"
            className="min-h-11 w-full rounded-lg border bg-background px-3 text-base"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="new-cost-amount" className="text-sm font-medium">
            金額（元）
          </label>
          <input
            id="new-cost-amount"
            type="number"
            inputMode="decimal"
            min="0"
            max="999999999999.99"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
            className="min-h-11 w-full rounded-lg border bg-background px-3 text-base"
          />
        </div>

        <div className="sm:col-span-2">
          <Button type="submit" className="min-h-11">
            <Plus aria-hidden="true" className="size-4" />
            {isSaving ? "儲存中…" : "新增成本"}
          </Button>
        </div>
      </fieldset>

      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {message}
      </p>

      {needsReload && (
        <Button
          type="button"
          variant="outline"
          className="mt-3 min-h-11"
          onClick={() => window.location.reload()}
        >
          重新載入
        </Button>
      )}
    </form>
  );
}