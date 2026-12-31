"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { HandCoins } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getTaipeiToday } from "@/lib/vehicle-stock-age";

type Props = {
  shopId: string;
  vehicleId: string;
  licensePlate: string;
  lastEditedAt: string | null;
};

export function RegisterVehicleSaleForm({
  shopId,
  vehicleId,
  licensePlate,
  lastEditedAt,
}: Props) {
  const router = useRouter();
  const id = useId();
  const requestLock = useRef(false);

  const [isSaving, setIsSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");

  const today = getTaipeiToday();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (requestLock.current || needsReload) return;

    const formData = new FormData(event.currentTarget);
    const soldOn = String(formData.get("soldOn") ?? "");
    const price = String(formData.get("actualPrice") ?? "").trim();

    if (
      !/^\d{1,12}(\.\d{1,2})?$/.test(price) ||
      Number(price) >= 1000000000000
    ) {
      setMessage("成交價須為非負數、最多兩位小數，且小於一兆。");
      return;
    }

    if (!soldOn || soldOn > getTaipeiToday()) {
      setMessage("請填寫有效成交日，且不可晚於今天。");
      return;
    }

    if (
      !window.confirm(
        `確定登記「${licensePlate}」成交？\n成交後會移出庫存，進入銷售管理的未交車分類。`
      )
    ) {
      return;
    }

    requestLock.current = true;
    setIsSaving(true);
    setMessage("");

    try {
      const saleId = crypto.randomUUID();

      const { data, error } = await createClient().rpc(
        "register_vehicle_sale",
        {
          p_shop_id: shopId,
          p_vehicle_id: vehicleId,
          p_sale_id: saleId,
          p_sold_on: soldOn,
          p_actual_price: price,
          p_expected_last_edited_at: lastEditedAt,
        }
      );

      if (error || data !== saleId) {
        setNeedsReload(true);

        setMessage(
          error?.code === "40001"
            ? "車輛已更新，請重新載入後確認。"
            : error?.code === "23505"
              ? "此車輛可能已有成交紀錄，請重新載入確認。"
              : error?.code === "42501"
                ? "目前沒有銷售編輯權限，請重新載入確認。"
                : error?.code === "22023"
                  ? "請確認成交日未早於收購日，以及成交資料是否正確。請重新載入後再操作。"
                  : "無法確認成交結果，請重新載入，確認庫存及銷售紀錄。"
        );
        return;
      }

      setMessage("成交已登記，正在開啟銷售管理…");
      router.push("/sales?status=pending");
      router.refresh();
    } catch {
      setNeedsReload(true);
      setMessage(
        "無法確認成交結果，請重新載入，確認庫存及銷售紀錄。"
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <details className="rounded-lg border bg-background">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <HandCoins aria-hidden="true" className="size-5" />
        登記成交
      </summary>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 border-t p-4"
      >
        <p className="text-sm text-muted-foreground">
          成交後移入「未交車」，原預計售價與成本會保留。
        </p>

        <fieldset
          disabled={isSaving || needsReload}
          className="space-y-4"
        >
          <legend className="sr-only">成交資料</legend>

          <div className="space-y-2">
            <label
              htmlFor={`${id}-date`}
              className="text-sm font-medium"
            >
              成交日 *
            </label>
            <input
              id={`${id}-date`}
              name="soldOn"
              type="date"
              required
              min="0001-01-01"
              max={today}
              defaultValue={today}
              className="min-h-11 w-full rounded-lg border bg-background px-3 text-base"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor={`${id}-price`}
              className="text-sm font-medium"
            >
              實際成交價 *
            </label>
            <input
              id={`${id}-price`}
              name="actualPrice"
              type="number"
              required
              min="0"
              max="999999999999.99"
              step="0.01"
              placeholder="請輸入實際成交金額"
              className="min-h-11 w-full rounded-lg border bg-background px-3 text-base"
            />
          </div>

          <button
            type="submit"
            className="min-h-11 w-full rounded-lg bg-blue-700 px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            {isSaving ? "登記中…" : "確認登記成交"}
          </button>
        </fieldset>

        {message && (
          <p
            role={needsReload ? "alert" : "status"}
            className="text-sm text-muted-foreground"
          >
            {message}
          </p>
        )}

        {needsReload && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 rounded-lg border px-4 text-sm"
          >
            重新載入確認
          </button>
        )}
      </form>
    </details>
  );
}