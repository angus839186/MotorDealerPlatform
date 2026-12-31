"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Search, Pencil, Trash2, Ellipsis, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { VehicleListingToggle } from "@/components/vehicle-listing-toggle";
import { RegisterVehicleSaleForm } from "@/components/register-vehicle-sale-form";

type ListingSnapshot = {
  is_listed: boolean;
  last_edited_at: string | null;
};
type Props = {
  vehicleId: string;
  licensePlate: string;
  canEdit: boolean;
  shopId: string;
  canDelete: boolean;
  lastEditedAt: string | null;
  canManageListing: boolean;
  canRegisterSale: boolean;
};

export function InventoryVehicleActions({
  vehicleId,
  licensePlate,
  canEdit,
  shopId,
  canDelete,
  lastEditedAt,
  canManageListing,
  canRegisterSale,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogId = useId();
  const deleteLock = useRef(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");
  const listingRequestId = useRef(0);

  const [listing, setListing] =
    useState<ListingSnapshot | null>(null);

  const [isLoadingListing, setIsLoadingListing] = useState(false);
  const [listingMessage, setListingMessage] = useState("");

  async function loadListing() {
    if (!canManageListing) return;

    const currentRequest = ++listingRequestId.current;

    setListing(null);
    setListingMessage("");
    setIsLoadingListing(true);

    try {
      const { data, error } = await createClient()
        .from("vehicles")
        .select("is_listed, last_edited_at")
        .eq("shop_id", shopId)
        .eq("id", vehicleId)
        .returns<ListingSnapshot[]>()
        .maybeSingle();

      if (currentRequest !== listingRequestId.current) return;

      if (
        error ||
        !data ||
        typeof data.is_listed !== "boolean" ||
        (
          data.last_edited_at !== null &&
          typeof data.last_edited_at !== "string"
        )
      ) {
        setListingMessage("無法讀取上架狀態，請重試或重新載入。");
        return;
      }

      setListing(data);
    } catch {
      if (currentRequest === listingRequestId.current) {
        setListingMessage("無法讀取上架狀態，請確認網路後重試。");
      }
    } finally {
      if (currentRequest === listingRequestId.current) {
        setIsLoadingListing(false);
      }
    }
  }

  async function handleDelete() {
    if (deleteLock.current || needsReload) return;

    dialogRef.current?.close();

    if (
      !window.confirm(
        `確定刪除「${licensePlate}」？\n車輛將從一般庫存移除，資料與照片仍會保留。`
      )
    ) {
      return;
    }

    deleteLock.current = true;
    setIsDeleting(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc(
        "soft_delete_vehicle",
        {
          p_shop_id: shopId,
          p_vehicle_id: vehicleId,
          p_expected_last_edited_at: lastEditedAt,
        }
      );

      if (error || data !== true) {
        setNeedsReload(true);
        setMessage(
          error
            ? "無法確認刪除結果，請重新載入確認。"
            : "車輛可能已更新、已刪除或權限已變更，請重新載入。"
        );
        return;
      }

      window.location.reload();
    } catch {
      setNeedsReload(true);
      setMessage("無法確認刪除結果，請重新載入確認。");
    } finally {
      setIsDeleting(false);
    }
  }

  const linkClass =
    "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border bg-background px-3 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700";

  function renderActions(showLabels = false) {
    return (
      <>
        <Link
          href={`/inventory/${vehicleId}`}
          aria-label={`檢視 ${licensePlate}`}
          title="檢視"
          className={linkClass}
        >
          <Search aria-hidden="true" className="size-5" />
          {showLabels && <span>檢視</span>}
        </Link>

        {canEdit && (
          <Link
            href={`/inventory/${vehicleId}/edit`}
            aria-label={`編輯 ${licensePlate}`}
            title="編輯"
            className={linkClass}
          >
            <Pencil aria-hidden="true" className="size-5" />
            {showLabels && <span>編輯</span>}
          </Link>
        )}

        {canDelete && (
          <button
            type="button"
            aria-label={`刪除 ${licensePlate}`}
            title="刪除"
            disabled={isDeleting || needsReload}
            onClick={handleDelete}
            className={`${linkClass} text-destructive disabled:opacity-50`}
          >
            <Trash2 aria-hidden="true" className="size-5" />
            {showLabels && (
              <span>{isDeleting ? "刪除中…" : "刪除"}</span>
            )}
          </button>
        )}
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {renderActions()}

        <button
          type="button"
          aria-label={`${licensePlate} 的全部操作`}
          title="全部操作"
          aria-haspopup="dialog"
          aria-controls={dialogId}
          className={linkClass}
          onClick={() => {
            const dialog = dialogRef.current;

            if (dialog && !dialog.open) {
              dialog.showModal();

              if (canManageListing) {
                void loadListing();
              }
            }
          }}
        >
          <Ellipsis aria-hidden="true" className="size-5" />
        </button>
      </div>

      <dialog
        ref={dialogRef}
        id={dialogId}
        aria-labelledby={`${dialogId}-title`}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[90vw] max-w-md overflow-y-auto rounded-2xl border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/40"
      >
        <header className="flex items-center justify-between gap-3 border-b p-5">
          <h2
            id={`${dialogId}-title`}
            className="min-w-0 break-words text-lg font-semibold"
          >
            {licensePlate}・全部操作
          </h2>

          <button
            type="button"
            aria-label="關閉全部操作"
            onClick={() => dialogRef.current?.close()}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <div className="grid gap-3 p-5">
          {renderActions(true)}
          {canRegisterSale && (
            <RegisterVehicleSaleForm
              shopId={shopId}
              vehicleId={vehicleId}
              licensePlate={licensePlate}
              lastEditedAt={lastEditedAt}
            />
          )}

          {canManageListing && (
            <div className="mt-2 border-t pt-4">
              {isLoadingListing ? (
                <p role="status" className="text-sm text-muted-foreground">
                  載入上架狀態中…
                </p>
              ) : listingMessage ? (
                <div className="space-y-2">
                  <p role="alert" className="text-sm text-destructive">
                    {listingMessage}
                  </p>

                  <button
                    type="button"
                    onClick={() => void loadListing()}
                    className={linkClass}
                  >
                    重新載入上架狀態
                  </button>
                </div>
              ) : listing ? (
                <VehicleListingToggle
                  key={`${listing.is_listed}-${listing.last_edited_at ?? "initial"}`}
                  shopId={shopId}
                  vehicleId={vehicleId}
                  initialIsListed={listing.is_listed}
                  lastEditedAt={listing.last_edited_at}
                />
              ) : null}
            </div>
          )}
        </div>
      </dialog>
      {message && (
        <div className="mt-2 space-y-2">
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
          {needsReload && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={linkClass}
            >
              重新載入
            </button>
          )}
        </div>
      )}
    </>
  );
}