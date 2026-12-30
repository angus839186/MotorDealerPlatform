"use client";

import Link from "next/link";
import { useTransition } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

type Props = {
  error: unknown;
  retry: () => void;
};

export default function DashboardError({ retry }: Props) {
  const [isPending, startTransition] = useTransition();

  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <section
        aria-labelledby="dashboard-error-title"
        className="mx-auto max-w-xl rounded-2xl border bg-card p-6 sm:p-8"
      >
        <AlertCircle
          aria-hidden="true"
          className="size-8 text-amber-600"
        />

        <h1
          id="dashboard-error-title"
          className="mt-4 text-xl font-semibold"
        >
          暫時無法載入頁面
        </h1>

        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          請確認網路連線後重試。若持續發生，請聯絡管理者協助確認。
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={isPending}
            onClick={() => startTransition(() => retry())}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {isPending ? "重試中…" : "重新載入資料"}
          </button>

          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted"
          >
            返回首頁
          </Link>
        </div>

        <p role="status" className="mt-4 text-sm text-muted-foreground">
          {isPending ? "正在重新讀取頁面資料…" : ""}
        </p>
      </section>
    </main>
  );
}