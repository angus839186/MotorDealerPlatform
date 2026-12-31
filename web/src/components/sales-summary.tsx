import "server-only";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import {
  getSalesPageAccess,
  requireShopAccess,
} from "@/lib/shop-access";

type Props = {
  embedded?: boolean;
};

export async function SalesSummary({
  embedded = false,
}: Props) {
  const { supabase, shop } = await requireShopAccess();
  const access = await getSalesPageAccess();

  if (access === "none") return null;

  function countQuery(status: "pending" | "delivered") {
    return supabase
      .from("vehicle_sales_list")
      .select("id", { count: "exact" })
      .eq("shop_id", shop.id)
      .eq("status", status)
      .limit(1);
  }

  const [pendingResult, deliveredResult] = await Promise.all([
    countQuery("pending"),
    countQuery("delivered"),
  ]);

  const pendingCount = pendingResult.count;
  const deliveredCount = deliveredResult.count;

  const sectionClass = embedded
    ? "mt-8 border-t pt-6"
    : "rounded-2xl border bg-card p-5 sm:p-8";

  if (
    pendingResult.error ||
    deliveredResult.error ||
    pendingCount === null ||
    deliveredCount === null ||
    !Number.isSafeInteger(pendingCount) ||
    !Number.isSafeInteger(deliveredCount) ||
    pendingCount < 0 ||
    deliveredCount < 0
  ) {
    console.error("[MotoStock] Sales summary failed", {
      pendingCode: pendingResult.error?.code ?? null,
      deliveredCode: deliveredResult.error?.code ?? null,
    });

    return (
      <section className={sectionClass}>
        <h2 className="font-semibold">
          暫時無法讀取銷售統計
        </h2>
        <Link
          href="/sales"
          className="mt-3 inline-flex min-h-11 items-center text-sm text-blue-700 underline"
        >
          前往銷售管理
        </Link>
      </section>
    );
  }

  const categories = [
    {
      label: "未交車",
      count: pendingCount,
      href: "/sales?status=pending",
    },
    {
      label: "已交車",
      count: deliveredCount,
      href: "/sales?status=delivered",
    },
  ];

  return (
    <section
      aria-labelledby="sales-summary-title"
      className={sectionClass}
    >
      <h2
        id="sales-summary-title"
        className="text-sm font-medium text-muted-foreground"
      >
        已成交
      </h2>

      <p className="mt-4 flex items-baseline gap-2">
        <span className="text-5xl font-bold tracking-tight tabular-nums">
          {pendingCount + deliveredCount}
        </span>
        <span className="text-base text-muted-foreground">
          台
        </span>
      </p>

      <p className="mt-2 text-xs text-muted-foreground">
        包含未交車與已交車，不包含已取消成交。
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
        {categories.map((category) => (
          <Link
            key={category.href}
            href={category.href}
            className="group flex min-w-0 items-center justify-between gap-2 rounded-xl bg-slate-50 p-4 transition-colors hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:p-5"
          >
            <div className="min-w-0">
              <h3 className="text-sm text-muted-foreground">
                {category.label}
              </h3>

              <p className="mt-2 flex flex-wrap items-baseline gap-1.5">
                <span className="text-2xl font-semibold tabular-nums sm:text-3xl">
                  {category.count}
                </span>
                <span className="text-xs text-muted-foreground">
                  台
                </span>
              </p>
            </div>

            <ChevronRight
              aria-hidden="true"
              className="size-5 shrink-0 text-slate-400 group-hover:text-blue-700"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}