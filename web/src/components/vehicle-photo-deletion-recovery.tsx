import "server-only";

import { VehiclePhotoDeleteButton } from "@/components/vehicle-photo-delete-button";
import {
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";

type Props = {
  vehicleId: string;
};

type PendingRequest = {
  request_id: string;
  file_name: string;
  requested_at: string;
};

function isPendingRequest(value: unknown): value is PendingRequest {
  if (!value || typeof value !== "object") return false;

  const row = value as Record<string, unknown>;

  return (
    typeof row.request_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      row.request_id
    ) &&
    typeof row.file_name === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i.test(
      row.file_name
    ) &&
    typeof row.requested_at === "string" &&
    Number.isFinite(Date.parse(row.requested_at))
  );
}

export async function VehiclePhotoDeletionRecovery({
  vehicleId,
}: Props) {
  const { supabase, shop } = await requireShopAccess();

  if ((await getVehiclePageAccess("photos")) !== "edit") {
    return null;
  }

  let requests: PendingRequest[];

  try {
    const { data, error } = await supabase.rpc(
      "get_pending_vehicle_photo_deletions",
      {
        p_shop_id: shop.id,
        p_vehicle_id: vehicleId,
      }
    );

    const result: unknown = data;

    if (
      error ||
      !Array.isArray(result) ||
      !result.every(isPendingRequest)
    ) {
      throw new Error("無法讀取未完成請求");
    }

    requests = result;
  } catch {
    return (
      <p role="status" className="mt-4 text-sm text-amber-700">
        無法讀取未完成的照片刪除請求，請確認網路與 SQL
        是否已執行，再重新整理照片。
      </p>
    );
  }

  if (requests.length === 0) return null;

  return (
    <section
      aria-label="未完成的照片刪除請求"
      className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"
    >
      <h3 className="font-semibold">未完成的照片刪除請求</h3>

      <p className="mt-1 text-sm text-muted-foreground">
        以下是你先前發起、尚未確認完成的請求。
        照片可能已刪除，請逐筆繼續確認。
      </p>

      <ul className="mt-3 space-y-3">
        {requests.map((request) => (
          <li
            key={request.request_id}
            className="overflow-hidden rounded-lg border bg-white"
          >
            <div className="space-y-1 p-3 text-sm">
              <p className="break-all">
                照片：{request.file_name}
              </p>

              <p className="text-muted-foreground">
                發起時間：
                {new Intl.DateTimeFormat("zh-TW", {
                  timeZone: "Asia/Taipei",
                  dateStyle: "short",
                  timeStyle: "short",
                }).format(new Date(request.requested_at))}
              </p>
            </div>

            <VehiclePhotoDeleteButton
              shopId={shop.id}
              vehicleId={vehicleId}
              fileName={request.file_name}
              initialRequestId={request.request_id}
            />
          </li>
        ))}
      </ul>

      {requests.length === 20 && (
        <p className="mt-3 text-sm text-muted-foreground">
          每次最多顯示 20 筆，完成後會重新載入其餘請求。
        </p>
      )}
    </section>
  );
}