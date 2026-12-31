import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Plus } from "lucide-react";
import {
  canCreateVehicle,
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";
import {
  getTaipeiToday,
  getStockAgeLabel,
} from "@/lib/vehicle-stock-age";
import { PageLoading } from "@/components/page-loading";
import { SalesSummary } from "@/components/sales-summary";

type VehicleRow = {
  id: string;
  license_plate: string;
  acquired_on: string;
  brand: { name: string } | null;
  model: { name: string } | null;
};

export default function Home() {
  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-2xl font-bold sm:text-3xl">
          營運總覽
        </h1>

        <Suspense
          fallback={
            <PageLoading
              label="載入營運資料中…"
              variant="cards"
            />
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
      <div className="mt-6 space-y-6">
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          此帳號沒有庫存概況查看權限，下方僅顯示已授權的銷售資訊。
        </p>

        <Suspense
          fallback={<PageLoading label="載入銷售統計中…" />}
        >
          <SalesSummary />
        </Suspense>
      </div>
    );
  }

  const today = getTaipeiToday();

  const [unlistedResult, listedResult, oldestResult] =
    await Promise.all([
      supabase
        .from("vehicle_inventory")
        .select("id", { count: "exact" })
        .limit(1)
        .eq("shop_id", shop.id)
        .eq("is_listed", false),

      supabase
        .from("vehicle_inventory")
        .select("id", { count: "exact" })
        .limit(1)
        .eq("shop_id", shop.id)
        .eq("is_listed", true),

      supabase
        .from("vehicle_inventory")
        .select(
          "id, license_plate, acquired_on, brand, model"
        )
        .eq("shop_id", shop.id)
        .lte("acquired_on", today)
        .order("acquired_on", { ascending: true })
        .order("id", { ascending: true })
        .limit(5)
        .returns<VehicleRow[]>(),
    ]);

  const unlistedCount = unlistedResult.count;
  const listedCount = listedResult.count;

  if (
    unlistedResult.error ||
    listedResult.error ||
    unlistedCount === null ||
    listedCount === null ||
    !Number.isSafeInteger(unlistedCount) ||
    !Number.isSafeInteger(listedCount) ||
    unlistedCount < 0 ||
    listedCount < 0
  ) {
    console.error("[MotoStock] Inventory summary failed", {
      unlisted: {
        status: unlistedResult.status,
        count: unlistedResult.count,
        errorCode: unlistedResult.error?.code ?? null,
        errorMessage: unlistedResult.error?.message ?? null,
      },
      listed: {
        status: listedResult.status,
        count: listedResult.count,
        errorCode: listedResult.error?.code ?? null,
        errorMessage: listedResult.error?.message ?? null,
      },
    });

    throw new Error("無法讀取庫存統計，請稍後再試。");
  }

  if (oldestResult.error || oldestResult.data === null) {
    throw new Error("無法讀取庫齡排行，請稍後再試。");
  }

  const totalCount = unlistedCount + listedCount;
  const oldestVehicles = oldestResult.data;

  const categories = [
    {
      label: "未上架",
      count: unlistedCount,
      href: "/inventory?listing=unlisted",
    },
    {
      label: "已上架",
      count: listedCount,
      href: "/inventory?listing=listed",
    },
  ];

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">{shop.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            統計日期：{today}
          </p>
        </div>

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

      <section
        aria-labelledby="inventory-summary-title"
        className="rounded-2xl border bg-card p-5 sm:p-8"
      >
        <h2
          id="inventory-summary-title"
          className="text-sm font-medium text-muted-foreground"
        >
          目前庫存
        </h2>

        <p className="mt-4 flex items-baseline gap-2">
          <span className="text-5xl font-bold tracking-tight tabular-nums">
            {totalCount}
          </span>
          <span className="text-base text-muted-foreground">
            台
          </span>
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
        <Suspense
          fallback={
            <p
              role="status"
              className="mt-8 border-t pt-6 text-sm text-muted-foreground"
            >
              載入銷售統計中…
            </p>
          }
        >
          <SalesSummary embedded />
        </Suspense>
        <section
          aria-labelledby="oldest-vehicles-title"
          className="mt-8 border-t pt-6"
        >
          <h2
            id="oldest-vehicles-title"
            className="text-lg font-semibold"
          >
            庫齡最長車輛
          </h2>

          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            列出庫齡最長前五台，包含未上架與已上架車輛。
            收購日期尚未到的車輛不列入排行。
          </p>

          {oldestVehicles.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              目前沒有可列入排行的車輛。
            </p>
          ) : (
            <ol className="mt-3 divide-y">
              {oldestVehicles.map((vehicle, index) => (
                <li key={vehicle.id}>
                  <Link
                    href={`/inventory/${vehicle.id}`}
                    className="flex items-center gap-3 rounded-lg py-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:gap-4"
                  >
                    <span
                      aria-hidden="true"
                      className="w-5 shrink-0 text-center text-sm text-muted-foreground"
                    >
                      {index + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold text-blue-700">
                        {vehicle.license_plate}
                      </p>

                      <p className="mt-1 break-words text-sm text-muted-foreground">
                        {vehicle.brand?.name ?? "品牌資料不可用"}
                        {" "}
                        {vehicle.model?.name ?? "車型資料不可用"}
                      </p>
                    </div>

                    <span className="shrink-0 text-sm font-semibold tabular-nums sm:text-base">
                      {getStockAgeLabel(
                        vehicle.acquired_on,
                        today
                      )}
                    </span>

                    <ChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-slate-400"
                    />
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      </section>
    </div>
  );
}