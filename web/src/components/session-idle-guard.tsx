"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  userId: string;
  children: ReactNode;
};

const IDLE_TIMEOUT_MS = 3 * 24 * 60 * 60 * 1000;

export function SessionIdleGuard({ userId, children }: Props) {
  const [status, setStatus] = useState<
    "checking" | "ready" | "expired" | "unavailable"
  >("checking");

  useEffect(() => {
    const storageKey = `motostock:last-activity:${userId}`;
    let stopped = false;
    let lastWrite = 0;

    function expire() {
      if (stopped) return;

      stopped = true;
      setStatus("expired");

      void (async () => {
        try {
          await createClient().auth.signOut({ scope: "local" });
        } catch {
          // 保留過期時間，避免回到後台時誤判為仍在使用。
        } finally {
          window.location.replace("/login?reason=idle");
        }
      })();
    }

    function checkActivity(recordActivity: boolean) {
      if (stopped) return;

      try {
        const now = Date.now();
        const stored = localStorage.getItem(storageKey);

        if (stored !== null) {
          const lastActivity = Number(stored);

          if (
            !Number.isFinite(lastActivity) ||
            lastActivity <= 0 ||
            lastActivity > now ||
            now - lastActivity >= IDLE_TIMEOUT_MS
          ) {
            expire();
            return;
          }
        }

        // 首次套用此功能時，為既有登入建立操作時間。
        // 後續僅在實際操作時更新，最多每 5 秒寫入一次。
        if (
          stored === null ||
          (recordActivity && now - lastWrite >= 5000)
        ) {
          localStorage.setItem(storageKey, String(now));
          lastWrite = now;
        }

        setStatus("ready");
      } catch {
        stopped = true;
        setStatus("unavailable");
      }
    }

    function handleInteraction(event: Event) {
      if (!event.isTrusted || document.hidden) return;
      checkActivity(true);
    }

    function handleVisibility() {
      if (!document.hidden) {
        // 先確認未逾期，才把回到網站視為使用。
        checkActivity(true);
      }
    }

    function handleStorage(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) {
        checkActivity(false);
      }
    }

    checkActivity(!document.hidden);

    const events = [
      "pointerdown",
      "keydown",
      "scroll",
    ] as const;

    events.forEach((eventName) => {
      window.addEventListener(eventName, handleInteraction, {
        capture: true,
        passive: true,
      });
    });

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleVisibility);
    window.addEventListener("pageshow", handleVisibility);
    window.addEventListener("storage", handleStorage);

    // 定時檢查只判斷逾期，不更新操作時間。
    const timer = window.setInterval(() => {
      checkActivity(false);
    }, 30_000);

    return () => {
      stopped = true;
      window.clearInterval(timer);

      events.forEach((eventName) => {
        window.removeEventListener(
          eventName,
          handleInteraction,
          true
        );
      });

      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );
      window.removeEventListener("focus", handleVisibility);
      window.removeEventListener("pageshow", handleVisibility);
      window.removeEventListener("storage", handleStorage);
    };
  }, [userId]);

  if (status === "ready") {
    return <>{children}</>;
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-50 p-6">
      <div role="status" className="max-w-md space-y-4 text-center">
        <p className="text-sm text-muted-foreground">
          {status === "expired"
            ? "已超過三天未使用，請重新登入。"
            : status === "unavailable"
              ? "無法讀取登入保存資料，請允許網站儲存資料後重新整理。"
              : "確認登入有效時間中…"}
        </p>

        {status === "unavailable" && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 rounded-lg border bg-white px-4 text-sm"
          >
            重新整理
          </button>
        )}
      </div>
    </main>
  );
}