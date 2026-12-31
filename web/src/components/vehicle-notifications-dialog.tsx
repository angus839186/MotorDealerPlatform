"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { Bell, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Notification = {
  vehicle_id: string;
  license_plate: string;
  brand_name: string;
  model_name: string;
  deadline_type: "insurance" | "emissions";
  due_on: string;
  days_remaining: number;
};

function isNotification(value: unknown): value is Notification {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return (
    "vehicle_id" in value &&
    typeof value.vehicle_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value.vehicle_id
    ) &&
    "license_plate" in value &&
    typeof value.license_plate === "string" &&
    "brand_name" in value &&
    typeof value.brand_name === "string" &&
    "model_name" in value &&
    typeof value.model_name === "string" &&
    "deadline_type" in value &&
    (
      value.deadline_type === "insurance" ||
      value.deadline_type === "emissions"
    ) &&
    "due_on" in value &&
    typeof value.due_on === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.due_on) &&
    "days_remaining" in value &&
    typeof value.days_remaining === "number" &&
    Number.isInteger(value.days_remaining)
  );
}

function deadlineLabel(days: number) {
  if (days < 0) return `逾期 ${Math.abs(days)} 天`;
  if (days === 0) return "今日到期";

  return `剩餘 ${days} 天`;
}

export function VehicleNotificationsDialog({
  shopId,
}: {
  shopId: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const requestId = useRef(0);
  const dialogId = useId();
  const pathname = usePathname();

  const [items, setItems] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [notificationCount, setNotificationCount] =
    useState<number | null>(null);

  const loadNotifications = useCallback(async () => {
    const currentRequest = ++requestId.current;

    setIsLoading(true);
    setMessage("");
    setItems([]);

    try {
      const { data, error } = await createClient().rpc(
        "get_vehicle_deadline_notifications",
        {
          p_shop_id: shopId,
        }
      );

      if (currentRequest !== requestId.current) return;

      if (
        error ||
        !Array.isArray(data) ||
        !data.every(isNotification)
      ) {
        setNotificationCount(null);
        setMessage("無法讀取通知，請重試或確認權限。");
        return;
      }

      setItems(data);
      setNotificationCount(data.length);
    } catch {
      if (currentRequest === requestId.current) {
        setNotificationCount(null);
        setMessage("無法讀取通知，請確認網路後重試。");
      }
    } finally {
      if (currentRequest === requestId.current) {
        setIsLoading(false);
      }
    }
  }, [shopId]);

  useEffect(() => {
    let lastRefresh = 0;

    function refreshVisibleNotifications() {
      if (
        document.hidden ||
        !buttonRef.current?.getClientRects().length ||
        dialogRef.current?.open
      ) {
        return;
      }

      const now = Date.now();

      // 合併短時間內重複觸發的視窗／可見性事件。
      if (now - lastRefresh < 10_000) return;

      lastRefresh = now;
      void loadNotifications();
    }

    refreshVisibleNotifications();

    const media = window.matchMedia("(min-width: 1024px)");

    window.addEventListener("focus", refreshVisibleNotifications);
    document.addEventListener(
      "visibilitychange",
      refreshVisibleNotifications
    );
    media.addEventListener(
      "change",
      refreshVisibleNotifications
    );

    const timer = window.setInterval(
      refreshVisibleNotifications,
      60_000
    );

    return () => {
      requestId.current += 1;
      window.clearInterval(timer);
      window.removeEventListener(
        "focus",
        refreshVisibleNotifications
      );
      document.removeEventListener(
        "visibilitychange",
        refreshVisibleNotifications
      );
      media.removeEventListener(
        "change",
        refreshVisibleNotifications
      );
    };
  }, [pathname, loadNotifications]);

  function openDialog() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;

    dialog.showModal();
    void loadNotifications();
  }

  function closeDialog() {
    requestId.current += 1;
    dialogRef.current?.close();
    setItems([]);
    setMessage("");
    setIsLoading(false);
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={
          notificationCount === null
            ? "開啟期限通知，數量尚未確認"
            : `開啟期限通知，共 ${notificationCount} 項`
        }
        title={
          notificationCount === null
            ? "期限通知，數量尚未確認"
            : `期限通知：${notificationCount} 項`
        }
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={openDialog}
        className="relative flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
      >
        <Bell aria-hidden="true" className="size-5" />

        <span
          aria-hidden="true"
          className={`absolute top-0 right-0 flex min-h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] leading-none font-semibold ring-2 ring-white ${notificationCount !== null && notificationCount > 0
              ? "bg-red-600 text-white"
              : "bg-slate-200 text-slate-600"
            }`}
        >
          {notificationCount === null
            ? isLoading
              ? "…"
              : "—"
            : notificationCount > 99
              ? "99+"
              : notificationCount}
        </span>
      </button>

      <dialog
        ref={dialogRef}
        id={dialogId}
        aria-labelledby={`${dialogId}-title`}
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[92vw] max-w-lg overflow-hidden rounded-2xl border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/40"
      >
        <div className="flex max-h-[90dvh] flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b p-5">
            <div>
              <h2
                id={`${dialogId}-title`}
                className="text-lg font-semibold"
              >
                期限通知
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                強制險、排氣檢驗：已逾期或 30 天內到期
              </p>
            </div>

            <button
              type="button"
              aria-label="關閉期限通知"
              onClick={closeDialog}
              className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </header>

          <div
            aria-busy={isLoading}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {isLoading ? (
              <p role="status" className="p-5 text-sm text-muted-foreground">
                載入通知中…
              </p>
            ) : message ? (
              <div className="space-y-3 p-5">
                <p role="alert" className="text-sm text-destructive">
                  {message}
                </p>
                <button
                  type="button"
                  onClick={() => void loadNotifications()}
                  className="min-h-11 rounded-lg border px-4 text-sm hover:bg-muted"
                >
                  重新載入
                </button>
              </div>
            ) : items.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">
                目前沒有需要提醒的期限。
              </p>
            ) : (
              <ul className="divide-y">
                {items.map((item) => (
                  <li key={`${item.vehicle_id}-${item.deadline_type}`}>
                    <Link
                      href={`/inventory/${item.vehicle_id}`}
                      onClick={closeDialog}
                      className="block space-y-2 p-5 hover:bg-muted/50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="break-words font-semibold">
                          {item.license_plate}
                        </p>

                        <span
                          className={`rounded-md px-2 py-1 text-xs font-medium ${item.days_remaining <= 0
                            ? "bg-red-50 text-red-700"
                            : "bg-amber-50 text-amber-700"
                            }`}
                        >
                          {deadlineLabel(item.days_remaining)}
                        </span>
                      </div>

                      <p className="break-words text-sm">
                        {item.brand_name} {item.model_name}
                      </p>

                      <p className="text-sm text-muted-foreground">
                        {item.deadline_type === "insurance"
                          ? "強制險"
                          : "排氣檢驗"}
                        {" · "}
                        {item.due_on}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}