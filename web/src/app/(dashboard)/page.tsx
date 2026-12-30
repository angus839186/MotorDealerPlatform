import Link from "next/link";
import { Suspense } from "react";
import { Bell, Package, Plus } from "lucide-react";
import {
  canCreateVehicle,
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";
import {
  getTaipeiToday,
  shiftCalendarDate,
} from "@/lib/vehicle-stock-age";

type Deadline = {
  vehicle_id: string;
  license_plate: string;
  brand_name: string;
  model_name: string;
  deadline_type: "insurance" | "emissions";
  due_on: string;
  days_remaining: number;
};

function isDeadline(value: unknown): value is Deadline {
  if (!value || typeof value !== "object") return false;

  const row = value as Record<string, unknown>;

  return (
    typeof row.vehicle_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      row.vehicle_id
    ) &&
    typeof row.license_plate === "string" &&
    typeof row.brand_name === "string" &&
    typeof row.model_name === "string" &&
    (row.deadline_type === "insurance" ||
      row.deadline_type === "emissions") &&
    typeof row.due_on === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(row.due_on) &&
    typeof row.days_remaining === "number" &&
    Number.isInteger(row.days_remaining)
  );
}

function deadlineLabel(days: number) {
  if (days < 0) return `逾期 ${Math.abs(days)} 天`;
  if (days === 0) return "今日到期";
  return `剩餘 ${days} 天`;
}

export default function Home() {
  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-bold sm:text-3xl">
          營運總覽
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          掌握庫存與車輛期限待辦。
        </p>

        <Suspense
          fallback={
            <p className="mt-6 text-sm text-muted-foreground">
              載入營運資料中…
            </p>
          }
        >
          <HomeContent />
        </Suspense>
      </div>
    </main>
  );
}

async function HomeContent() {
  const { supabase, shop } = await requireShopAccess();

  const [overviewAccess, allowCreate] = await Promise.all([
    getVehiclePageAccess("basic"),
    canCreateVehicle(),
  ]);

  if (overviewAccess === "none") {
    return (
      <section className="mt-6 rounded-xl border bg-card p-6">
        <p className="text-sm text-muted-foreground">
          此帳號沒有查看車輛概況的權限，請聯絡車行老闆。
        </p>
      </section>
    );
  }

  const today = getTaipeiToday();
  const longStockDate = shiftCalendarDate(today, -180);

  const [
    totalResult,
    unlistedResult,
    listedResult,
    longStockResult,
    deadlinesResult,
    age0To59Result,
    age60To89Result,
    age90To179Result,
  ] = await Promise.all([
    supabase
      .from("vehicle_inventory")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id),

    supabase
      .from("vehicle_inventory")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id)
      .eq("is_listed", false),

    supabase
      .from("vehicle_inventory")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id)
      .eq("is_listed", true),

    supabase
      .from("vehicle_inventory")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id)
      .lte("acquired_on", longStockDate),

    supabase.rpc("get_vehicle_deadline_notifications", {
      p_shop_id: shop.id,
    }),

    supabase
      .from("vehicle_inventory")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id)
      .gte("acquired_on", shiftCalendarDate(today, -59))
      .lte("acquired_on", today),

    supabase
      .from("vehicle_inventory")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id)
      .gte("acquired_on", shiftCalendarDate(today, -89))
      .lte("acquired_on", shiftCalendarDate(today, -60)),

    supabase
      .from("vehicle_inventory")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id)
      .gte("acquired_on", shiftCalendarDate(today, -179))
      .lte("acquired_on", shiftCalendarDate(today, -90)),
  ]);

  const countResults = [
    totalResult,
    unlistedResult,
    listedResult,
    longStockResult,
    age0To59Result,
    age60To89Result,
    age90To179Result,
  ];

  if (
    countResults.some(
      (result) =>
        result.error ||
        result.count === null ||
        !Number.isSafeInteger(result.count) ||
        result.count < 0
    )
  ) {
    throw new Error("無法讀取庫存統計，請稍後再試。");
  }

  const notificationData: unknown = deadlinesResult.data;

  let deadlines: Deadline[] | null = null;

  if (
    !deadlinesResult.error &&
    Array.isArray(notificationData) &&
    notificationData.every(isDeadline)
  ) {
    deadlines = notificationData;
  }

  const cards = [
    {
      label: "目前庫存",
      count: totalResult.count,
      description: "包含未上架與已上架車輛",
    },
    {
      label: "未上架",
      count: unlistedResult.count,
      description: "尚未設定為展示販售",
    },
    {
      label: "已上架",
      count: listedResult.count,
      description: "已設定為展示販售",
    },
    {
      label: "長期庫存",
      count: longStockResult.count,
      description: "庫齡滿 180 天",
    },
  ];
  const stockAgeGroups = [
    { label: "0～59 天", count: age0To59Result.count ?? 0 },
    { label: "60～89 天", count: age60To89Result.count ?? 0 },
    { label: "90～179 天", count: age90To179Result.count ?? 0 },
    { label: "180 天以上", count: longStockResult.count ?? 0 },
  ];

  const stockAgeTotal = stockAgeGroups.reduce(
    (sum, group) => sum + group.count,
    0
  );
  const linkClass =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border bg-card px-4 text-sm font-medium hover:bg-muted";

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">{shop.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            統計日期：{today}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/inventory" className={linkClass}>
            <Package aria-hidden="true" className="size-4" />
            查看庫存
          </Link>

          {allowCreate && (
            <Link
              href="/inventory/new"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
            >
              <Plus aria-hidden="true" className="size-4" />
              新增庫存
            </Link>
          )}
        </div>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border bg-card p-5"
          >
            <dt className="text-sm font-medium text-muted-foreground">
              {card.label}
            </dt>

            <dd className="mt-3 text-3xl font-semibold tabular-nums">
              {card.count}
              <span className="ml-2 text-sm font-medium">台</span>
            </dd>

            <p className="mt-3 text-xs text-muted-foreground">
              {card.description}
            </p>
          </div>
        ))}
      </dl>
      <section
        aria-labelledby="stock-age-title"
        className="rounded-xl border bg-card p-5 sm:p-6"
      >
        <h2 id="stock-age-title" className="text-lg font-semibold">
          庫齡分布
        </h2>

        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          包含未上架與已上架車輛，依台灣日期計算。
          收購日期尚未到的車輛不列入分布。
        </p>

        <dl className="mt-5 space-y-5">
          {stockAgeGroups.map((group) => {
            const percentage =
              stockAgeTotal === 0
                ? 0
                : (group.count / stockAgeTotal) * 100;

            return (
              <div key={group.label}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <dt>{group.label}</dt>
                  <dd className="font-medium tabular-nums">
                    {group.count} 台
                  </dd>
                </div>

                <div
                  aria-hidden="true"
                  className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>
            );
          })}
        </dl>
      </section>
      <section
        id="deadline-tasks"
        aria-labelledby="deadline-tasks-title"
        className="overflow-hidden rounded-xl border bg-card"
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
          <h2
            id="deadline-tasks-title"
            className="flex items-center gap-2 text-lg font-semibold"
          >
            <Bell aria-hidden="true" className="size-5" />
            期限待辦
          </h2>

          {deadlines !== null && (
            <p className="text-sm text-muted-foreground">
              共 {deadlines.length} 項
            </p>
          )}
        </header>

        <p className="border-b px-5 py-3 text-xs leading-5 text-muted-foreground">
          強制險、排氣檢驗：已逾期或未來 30 天內到期。
          同一台車可能有多項待辦。
        </p>

        {deadlines === null ? (
          <div className="space-y-3 p-5">
            <p role="status" className="text-sm text-muted-foreground">
              暫時無法讀取期限待辦，請重新整理或確認操作權限。
            </p>
            <a href="/#deadline-tasks" className={linkClass}>
              重新載入
            </a>
          </div>
        ) : deadlines.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            目前沒有已逾期或未來 30 天內到期的項目。
          </p>
        ) : (
          <ul className="max-h-[32rem] divide-y overflow-y-auto">
            {deadlines.map((item) => (
              <li
                key={`${item.vehicle_id}-${item.deadline_type}`}
              >
                <Link
                  href={`/inventory/${item.vehicle_id}`}
                  className="flex flex-wrap items-center justify-between gap-3 p-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-700"
                >
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-blue-700">
                      {item.license_plate}
                    </p>

                    <p className="mt-1 break-words text-sm">
                      {item.brand_name} {item.model_name}
                    </p>

                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.deadline_type === "insurance"
                        ? "強制險"
                        : "排氣檢驗"}
                      {" · "}
                      {item.due_on}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium ${item.days_remaining <= 0
                      ? "bg-red-50 text-red-700"
                      : "bg-amber-50 text-amber-700"
                      }`}
                  >
                    {deadlineLabel(item.days_remaining)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}