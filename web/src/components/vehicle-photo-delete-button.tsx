"use client";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  vehicleId: string;
  fileName: string;
  initialRequestId?: string;
};

export function VehiclePhotoDeleteButton({
  shopId,
  vehicleId,
  fileName,
  initialRequestId,
}: Props) {
  const requestId = useRef<string | null>(
    initialRequestId ?? null
  );
  const busy = useRef(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [message, setMessage] = useState("");

  async function handleDelete() {
    if (busy.current) return;

    const confirmation = requestId.current
      ? "繼續處理這筆刪除請求？若原照片仍存在，會永久刪除；若已刪除，會確認完成紀錄。"
      : "確定永久刪除這張照片？刪除後無法復原。";

    if (!window.confirm(confirmation)) {
      return;
    }

    busy.current = true;
    setIsDeleting(true);
    setMessage("");

    try {
      const supabase = createClient();
      const operationId = requestId.current ?? crypto.randomUUID();
      requestId.current = operationId;

      const expectedPath = `${shopId}/${vehicleId}/${fileName}`;

      const { data: receipt, error: prepareError } =
        await supabase.rpc("prepare_vehicle_photo_deletion", {
          p_request_id: operationId,
          p_shop_id: shopId,
          p_vehicle_id: vehicleId,
          p_file_name: fileName,
        });

      if (prepareError) {
        throw new Error(
          "無法建立刪除請求，請確認網路、操作權限及 SQL 是否已執行。"
        );
      }

      if (
        !receipt ||
        typeof receipt !== "object" ||
        Array.isArray(receipt) ||
        receipt.request_id !== operationId ||
        receipt.object_name !== expectedPath ||
        typeof receipt.storage_version !== "string" ||
        receipt.storage_version.length === 0 ||
        typeof receipt.completed !== "boolean"
      ) {
        throw new Error(
          "無法確認刪除請求，尚未進行本次照片刪除。請稍後重試。"
        );
      }

      if (!receipt.completed) {
        // 指定版本，避免誤刪同一路徑下的其他版本。
        // 即使刪除回應失敗，仍交由下一步確認實際結果。
        try {
          await supabase.storage.from("vehicle-photos").remove([
            {
              path: receipt.object_name,
              versionId: receipt.storage_version,
            },
          ]);
        } catch {
          // 網路中斷時，檔案仍可能已刪除。
        }

        const { data: confirmed, error: confirmError } =
          await supabase.rpc("confirm_vehicle_photo_deletion", {
            p_request_id: operationId,
          });

        if (confirmError || confirmed !== true) {
          throw new Error(
            "尚未確認照片刪除及編輯者紀錄完成。照片可能已刪除，請保留此頁並按「重試確認」。"
          );
        }
      }

      setMessage("照片已刪除，正在更新相簿。");

      // 回到第一頁，避免刪除最後一張後停在空白分頁。
      window.location.assign(
        `/inventory/${vehicleId}?photoPage=1#vehicle-photos`
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "無法確認刪除結果，請保留此頁並重試。"
      );
    } finally {
      busy.current = false;
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-2 border-t p-3">
      <button
        type="button"
        disabled={isDeleting}
        onClick={handleDelete}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm text-red-600 hover:bg-red-50 disabled:cursor-wait disabled:opacity-50"
      >
        <Trash2 size={16} aria-hidden="true" />
        {isDeleting
          ? "處理中…"
          : initialRequestId || (message && requestId.current)
            ? "繼續刪除／確認"
            : "刪除照片"}
      </button>

      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  );
}