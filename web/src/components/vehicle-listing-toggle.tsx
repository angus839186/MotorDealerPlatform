"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  vehicleId: string;
  initialIsListed: boolean;
  lastEditedAt: string | null;
};

export function VehicleListingToggle({
  shopId,
  vehicleId,
  initialIsListed,
  lastEditedAt,
}: Props) {
  const saveLock = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");

  async function toggleListing() {
    if (saveLock.current || needsReload) return;

    saveLock.current = true;
    setIsSaving(true);
    setMessage("");

    try {
      const { data, error } = await createClient().rpc(
        "set_vehicle_listing_status",
        {
          p_shop_id: shopId,
          p_vehicle_id: vehicleId,
          p_is_listed: !initialIsListed,
          p_expected_last_edited_at: lastEditedAt,
        }
      );

      if (error || data !== true) {
        setNeedsReload(true);
        setMessage(
          error?.code === "42501"
            ? "目前沒有調整上架狀態的權限。"
            : error
              ? "儲存結果未確認，請重新載入。"
              : "車輛資料已變更或已刪除，請重新載入。"
        );
        return;
      }

      window.location.reload();
    } catch {
      setNeedsReload(true);
      setMessage("無法確認儲存結果，請重新載入。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="min-w-36 space-y-2">
      <p className="text-sm text-muted-foreground">
        上架狀態
      </p>

      <div className="flex items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={initialIsListed}
          aria-label="切換車輛上架狀態"
          disabled={isSaving || needsReload}
          onClick={() => void toggleListing()}
          className="inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50"
        >
          <span
            aria-hidden="true"
            className={`relative block h-8 w-14 rounded-full transition-colors ${
              initialIsListed ? "bg-emerald-500" : "bg-slate-300"
            }`}
          >
            <span
              className={`absolute left-1 top-1 size-6 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                initialIsListed ? "translate-x-6" : "translate-x-0"
              }`}
            />
          </span>
        </button>

        <span className="text-sm font-medium" aria-live="polite">
          {isSaving
            ? "儲存中…"
            : initialIsListed
              ? "已上架"
              : "未上架"}
        </span>
      </div>

      {message && (
        <p role="alert" className="max-w-56 text-sm text-destructive">
          {message}
        </p>
      )}

      {needsReload && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-lg border px-3 text-sm hover:bg-muted"
        >
          重新載入
        </button>
      )}
    </div>
  );
}