"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Undo2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  saleId: string;
  licensePlate: string;
  status: "pending" | "delivered";
  version: number | string;
  canEdit: boolean;
};

export function SaleRowActions({
  shopId,
  saleId,
  licensePlate,
  status,
  version,
  canEdit,
}: Props) {
  const router = useRouter();
  const requestLock = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");

  const expectedVersion = Number(version);
  const validVersion =
    Number.isSafeInteger(expectedVersion) &&
    expectedVersion > 0;

  async function updateStatus(target: "delivered" | "cancelled") {
    if (
      requestLock.current ||
      needsReload ||
      !validVersion ||
      !canEdit ||
      status !== "pending"
    ) {
      return;
    }

    const confirmed = window.confirm(
      target === "delivered"
        ? `確定「${licensePlate}」已交車？\n確認後移入已交車，目前不提供取消成交。`
        : `確定取消「${licensePlate}」的成交？\n原成交紀錄會保留，車輛恢復為未上架庫存。`
    );

    if (!confirmed) return;

    requestLock.current = true;
    setIsSaving(true);
    setMessage("");

    try {
      const { data, error } = await createClient().rpc(
        "update_vehicle_sale_status",
        {
          p_shop_id: shopId,
          p_sale_id: saleId,
          p_target_status: target,
          p_expected_version: expectedVersion,
        }
      );

      if (error || data !== true) {
        setNeedsReload(true);
        setMessage(
          error?.code === "42501"
            ? "目前沒有銷售編輯權限，請重新載入確認。"
            : "無法確認操作結果，紀錄可能已更新。請重新載入確認。"
        );
        return;
      }

      setNeedsReload(true);
      setMessage(
        target === "delivered"
          ? "已確認交車，正在更新清單…"
          : "成交已取消，車輛已恢復未上架庫存。"
      );
      router.refresh();
    } catch {
      setNeedsReload(true);
      setMessage("無法確認操作結果，請重新載入確認。");
    } finally {
      setIsSaving(false);
    }
  }

  if (status === "delivered") {
    return (
      <span className="text-sm text-muted-foreground">
        已交車
      </span>
    );
  }

  if (!canEdit) {
    return (
      <span className="text-sm text-muted-foreground">
        僅查看
      </span>
    );
  }

  const disabled = isSaving || needsReload || !validVersion;
  const buttonClass =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border bg-background px-3 text-sm disabled:opacity-50";

  return (
    <div className="min-w-48 space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => void updateStatus("delivered")}
          className={`${buttonClass} text-blue-700`}
        >
          <Check aria-hidden="true" className="size-4" />
          確認交車
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => void updateStatus("cancelled")}
          className={`${buttonClass} text-destructive`}
        >
          <Undo2 aria-hidden="true" className="size-4" />
          取消成交
        </button>
      </div>

      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}

      {(needsReload || !validVersion) && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className={buttonClass}
        >
          重新載入確認
        </button>
      )}
    </div>
  );
}