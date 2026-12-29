"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  vehicleId: string;
  initialPrice: string | null;
  lastEditedAt: string | null;
};

export function VehiclePricingForm({
  shopId,
  vehicleId,
  initialPrice,
  lastEditedAt,
}: Props) {
  const [price, setPrice] = useState(initialPrice ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");
  const saveLock = useRef(false);

  async function savePrice(value: string | null) {
    if (saveLock.current || needsReload) return;

    if (value === initialPrice) {
      setMessage("售價未變更。");
      return;
    }

    if (
      value !== null &&
      (
        !/^\d{1,12}(\.\d{1,2})?$/.test(value) ||
        Number(value) >= 1000000000000
      )
    ) {
      setMessage("售價須為非負數，最多兩位小數，且小於一兆。");
      return;
    }

    if (
      value === null &&
      initialPrice !== null &&
      !window.confirm("確定清除這台車的預計售價？")
    ) {
      return;
    }

    saveLock.current = true;
    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc(
        "set_vehicle_expected_price",
        {
          p_shop_id: shopId,
          p_vehicle_id: vehicleId,
          p_expected_price: value,
          p_expected_last_edited_at: lastEditedAt,
        }
      );

      if (error || data !== true) {
        setNeedsReload(true);
        setMessage(
          error?.code === "42501"
            ? "目前沒有售價編輯權限，請重新載入確認。"
            : error
              ? "無法確認儲存結果，請重新載入確認。"
              : "車輛可能已被更新或刪除，請重新載入後再修改。"
        );
        return;
      }

      window.location.reload();
    } catch {
      setNeedsReload(true);
      setMessage("無法確認儲存結果，請重新載入確認。");
    } finally {
      setIsSaving(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = price.trim();
    void savePrice(value === "" ? null : value);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 border-t pt-6">
      <fieldset
        disabled={isSaving || needsReload}
        className="space-y-4"
      >
        <legend className="sr-only">修改預計售價</legend>

        <div className="space-y-2">
          <label
            htmlFor="vehicle-expected-price"
            className="text-sm font-medium"
          >
            修改預計售價（元）
          </label>
          <input
            id="vehicle-expected-price"
            type="number"
            inputMode="decimal"
            min="0"
            max="999999999999.99"
            step="0.01"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            className="min-h-11 w-full rounded-lg border bg-background px-3 text-base sm:max-w-sm"
          />
          <p className="text-sm text-muted-foreground">
            留空儲存代表清除設定；輸入 0 代表售價為零。
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" className="min-h-11">
            {isSaving ? "儲存中…" : "儲存售價"}
          </Button>

          {initialPrice !== null && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-destructive"
              onClick={() => {
                void savePrice(null);
              }}
            >
              清除預計售價
            </Button>
          )}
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