import Link from "next/link";
import { Suspense } from "react";
import { canCreateVehicle, getVehiclePageAccess, requireShopAccess } from "@/lib/shop-access";
import { PREPARATION_STATUSES } from "@/lib/vehicle-statuses";
import {
  getTaipeiToday,
  shiftCalendarDate,
  getStockAgeLabel,
} from "@/lib/vehicle-stock-age";
import { InventoryFilterDialog } from "@/components/inventory-filter-dialog";
import { InventoryVehicleActions } from "@/components/inventory-vehicle-actions";

const inventorySortOptions = [
  {
    value: "acquired_desc",
    label: "最近收購",
    column: "acquired_on",
    ascending: false,
  },
  {
    value: "acquired_asc",
    label: "最早收購",
    column: "acquired_on",
    ascending: true,
  },
  {
    value: "year_desc",
    label: "年份新到舊",
    column: "manufacture_year",
    ascending: false,
  },
  {
    value: "year_asc",
    label: "年份舊到新",
    column: "manufacture_year",
    ascending: true,
  },
  {
    value: "age_desc",
    label: "庫齡長到短",
    column: "acquired_on",
    ascending: true,
  },
  {
    value: "age_asc",
    label: "庫齡短到長",
    column: "acquired_on",
    ascending: false,
  },
] as const;
const stockAgeOptions = [
  { value: "", label: "全部庫齡", minDays: 0, maxDays: null },
  { value: "0_59", label: "0～59 天", minDays: 0, maxDays: 59 },
  { value: "60_89", label: "60～89 天", minDays: 60, maxDays: 89 },
  { value: "90_179", label: "90～179 天", minDays: 90, maxDays: 179 },
  { value: "180_plus", label: "180 天以上", minDays: 180, maxDays: null },
] as const;

type VehicleEditorRow = {
  vehicle_id: string;
  editor_name: string;
  last_edited_at: string | null;
};

type SearchParams = {
  page?: string | string[];
  pageSize?: string | string[];
  preparationStatus?: string | string[];
  brandId?: string | string[];
  sort?: string | string[];
  stockAge?: string | string[];
};
type BrandOption = {
  id: string;
  name: string;
  is_active: boolean;
};
type VehicleRow = {
  id: string;
  license_plate: string;
  acquired_on: string;
  parking_location: string | null;
  manufacture_year: number | null;
  displacement_cc: number | string | null;
  mileage_km: number | string | null;
  brand: { name: string } | null;
  model: { name: string } | null;
  registration_status: string | null;
  preparation_status: string | null;
};
function isVehicleEditorRow(value: unknown): value is VehicleEditorRow {
  if (typeof value !== "object" || value === null) return false;

  return (
    "vehicle_id" in value &&
    typeof value.vehicle_id === "string" &&
    "editor_name" in value &&
    typeof value.editor_name === "string" &&
    "last_edited_at" in value &&
    (value.last_edited_at === null ||
      typeof value.last_edited_at === "string")
  );
}

export default function InventoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">庫存管理</h1>
            <p className="mt-2 text-sm text-muted-foreground">查詢與管理車輛資料。</p>
          </div>

          <Suspense fallback={null}>
            <NewInventoryLink />
          </Suspense>
        </div>

        <Suspense fallback={<p className="mt-6 text-muted-foreground">載入庫存中…</p>}>
          <InventoryList searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function NewInventoryLink() {
  if (!(await canCreateVehicle())) return null;

  return (
    <Link href="/inventory/new" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80">
      新增庫存
    </Link>
  );
}

async function InventoryList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { supabase, shop, membership } = await requireShopAccess();

  const basicAccess = await getVehiclePageAccess("basic");
  const canEditBasic = basicAccess === "edit";

  if (basicAccess === "none") {
    return (
      <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
        此帳號沒有查看車輛基本資料的權限，請聯絡車行老闆。
      </p>
    );
  }

  const params = await searchParams;
  const requestedSort =
    typeof params.sort === "string" ? params.sort : "acquired_desc";

  const sortOption =
    inventorySortOptions.find((option) => option.value === requestedSort) ??
    inventorySortOptions[0];

  const sortKey = sortOption.value;
  const today = getTaipeiToday();

  const requestedStockAge =
    typeof params.stockAge === "string" ? params.stockAge : "";

  const stockAgeOption =
    stockAgeOptions.find((option) => option.value === requestedStockAge) ??
    stockAgeOptions[0];

  const stockAge = stockAgeOption.value;

  const acquiredFrom =
    stockAge && stockAgeOption.maxDays !== null
      ? shiftCalendarDate(today, -stockAgeOption.maxDays)
      : null;

  const acquiredTo = stockAge
    ? shiftCalendarDate(today, -stockAgeOption.minDays)
    : null;

  const requestedPage = Number(
    typeof params.page === "string" ? params.page : "1"
  );

  const requestedPageSize = Number(
    typeof params.pageSize === "string" ? params.pageSize : "20"
  );

  const pageSize =
    Number.isSafeInteger(requestedPageSize) &&
      requestedPageSize >= 1 &&
      requestedPageSize <= 100
      ? requestedPageSize
      : 20;

  const rawPreparationStatus =
    typeof params.preparationStatus === "string"
      ? params.preparationStatus
      : "";

  const preparationStatus =
    rawPreparationStatus === "unset" ||
      PREPARATION_STATUSES.some((status) => status === rawPreparationStatus)
      ? rawPreparationStatus
      : "";
  const { data: brandRows, error: brandsError } = await supabase
    .from("vehicle_brands")
    .select("id, name, is_active")
    .eq("shop_id", shop.id)
    .order("name")
    .returns<BrandOption[]>();

  if (brandsError) {
    throw new Error("無法讀取品牌篩選選項，請稍後再試。");
  }

  const brands = brandRows ?? [];

  const rawBrandId =
    typeof params.brandId === "string" ? params.brandId : "";

  const brandId = brands.some((brand) => brand.id === rawBrandId)
    ? rawBrandId
    : "";
  let countQuery = supabase
    .from("vehicles")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shop.id);

  if (preparationStatus === "unset") {
    countQuery = countQuery.is("preparation_status", null);
  } else if (preparationStatus) {
    countQuery = countQuery.eq("preparation_status", preparationStatus);
  }
  if (brandId) {
    countQuery = countQuery.eq("brand_id", brandId);
  }
  if (acquiredFrom) {
    countQuery = countQuery.gte("acquired_on", acquiredFrom);
  }
  if (acquiredTo) {
    countQuery = countQuery.lte("acquired_on", acquiredTo);
  }
  const { count, error: countError } = await countQuery;

  if (countError) {
    throw new Error("無法讀取庫存數量，請稍後再試。");
  }

  const total = count ?? 0;

  if (total === 0) {
    return (
      <section className="mt-6">
        <InventoryPageSize
          pageSize={pageSize}
          preparationStatus={preparationStatus}
          brandId={brandId}
          brands={brands}
          sortKey={sortKey}
          stockAge={stockAge}
        />
        <p className="mt-4 rounded-xl border bg-card p-6 text-muted-foreground">
          {preparationStatus || brandId || stockAge
            ? "沒有符合條件的車輛。"
            : "目前尚無庫存資料。"}
        </p>
      </section>
    );
  }

  const totalPages = Math.ceil(total / pageSize);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, totalPages)
      : 1;

  const from = (page - 1) * pageSize;

  function pageHref(targetPage: number) {
    const query = new URLSearchParams({
      page: String(targetPage),
      pageSize: String(pageSize),
    });

    if (preparationStatus) {
      query.set("preparationStatus", preparationStatus);
    }
    if (brandId) {
      query.set("brandId", brandId);
    }
    query.set("sort", sortKey);
    if (stockAge) {
      query.set("stockAge", stockAge);
    }
    return `/inventory?${query.toString()}`;
  }

  let vehicleQuery = supabase
    .from("vehicles")
    .select(`
      id,
      license_plate,
      acquired_on,
      parking_location,
      manufacture_year,
      displacement_cc,
      mileage_km,
      brand:vehicle_brands(name),
      model:vehicle_models(name),
      registration_status,
preparation_status
    `)
    .eq("shop_id", shop.id);

  if (preparationStatus === "unset") {
    vehicleQuery = vehicleQuery.is("preparation_status", null);
  } else if (preparationStatus) {
    vehicleQuery = vehicleQuery.eq(
      "preparation_status",
      preparationStatus
    );
  }
  if (brandId) {
    vehicleQuery = vehicleQuery.eq("brand_id", brandId);
  }
  if (acquiredFrom) {
    vehicleQuery = vehicleQuery.gte("acquired_on", acquiredFrom);
  }
  if (acquiredTo) {
    vehicleQuery = vehicleQuery.lte("acquired_on", acquiredTo);
  }
  const { data: vehicles, error } = await vehicleQuery
    .order(sortOption.column, {
      ascending: sortOption.ascending,
      nullsFirst: false,
    })
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + pageSize - 1)
    .returns<VehicleRow[]>();

  if (error) {
    throw new Error("無法讀取庫存清單，請稍後再試。");
  }
  const { data: editorRows, error: editorsError } = await supabase.rpc(
    "get_vehicle_last_editors",
    {
      p_vehicle_ids: (vehicles ?? []).map((vehicle) => vehicle.id),
    }
  );

  if (
    editorsError ||
    !Array.isArray(editorRows) ||
    !editorRows.every(isVehicleEditorRow)
  ) {
    throw new Error("無法讀取最近編輯者，請稍後再試。");
  }

  const editorNames = new Map<string, string>(
    (editorRows ?? []).map(
      (row) => [row.vehicle_id, row.editor_name] as const
    )
  );
  const editorVersions = new Map<string, string | null>(
    editorRows.map(
      (row) => [row.vehicle_id, row.last_edited_at] as const
    )
  );

  const pageLinkClass = "inline-flex min-h-11 items-center rounded-lg border bg-card px-4 text-sm hover:bg-muted";

  return (
    <section className="mt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          符合條件共 {total} 筆車輛資料
        </p>
        <InventoryPageSize
          pageSize={pageSize}
          preparationStatus={preparationStatus}
          brandId={brandId}
          brands={brands}
          sortKey={sortKey}
          stockAge={stockAge}
        />
      </div>
      <div className="hidden overflow-x-auto rounded-xl border bg-card lg:block">
        <table className="w-full min-w-[1280px] text-left text-sm">
          <caption className="sr-only">車輛庫存清單</caption>

          <thead className="border-b bg-muted/50 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-4 font-medium">車輛</th>
              <th scope="col" className="px-4 py-4 font-medium">車牌</th>
              <th scope="col" className="px-4 py-4 font-medium">年份</th>
              <th scope="col" className="px-4 py-4 font-medium">整備狀態</th>
              <th scope="col" className="px-4 py-4 font-medium">車籍狀態</th>
              <th scope="col" className="px-4 py-4 font-medium">收購日</th>
              <th scope="col" className="px-4 py-4 font-medium">庫齡</th>
              <th scope="col" className="px-4 py-4 font-medium">
                最近編輯者
              </th>
              <th scope="col" className="px-4 py-4 font-medium">
                操作
              </th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {(vehicles ?? []).map((vehicle) => (
              <tr key={vehicle.id} className="hover:bg-muted/30">
                <td className="min-w-48 px-4 py-5">
                  <Link
                    href={`/inventory/${vehicle.id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-blue-700 hover:underline"
                  >
                    {vehicle.brand?.name ?? "品牌資料不可用"}{" "}
                    {vehicle.model?.name ?? "車型資料不可用"}
                  </Link>
                  <p className="mt-2 text-xs text-muted-foreground">
                    停放位置：{vehicle.parking_location ?? "未填寫"}
                  </p>
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  {vehicle.license_plate}
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  {vehicle.manufacture_year ?? "未填寫"}
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  <span
                    className={`rounded-md px-2 py-1 text-xs font-medium ${vehicle.preparation_status === "已整備"
                      ? "bg-emerald-50 text-emerald-700"
                      : vehicle.preparation_status === "未整備"
                        ? "bg-amber-50 text-amber-700"
                        : "bg-muted text-muted-foreground"
                      }`}
                  >
                    {vehicle.preparation_status ?? "未設定"}
                  </span>
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  <span className="rounded-md bg-muted px-2 py-1 text-xs">
                    {vehicle.registration_status ?? "未設定"}
                  </span>
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  {vehicle.acquired_on}
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  {getStockAgeLabel(vehicle.acquired_on, today)}
                </td>
                <td className="px-4 py-5">
                  {editorNames.get(vehicle.id) ?? "未紀錄"}
                </td>
                <td className="min-w-64 px-4 py-5">
                  <InventoryVehicleActions
                    vehicleId={vehicle.id}
                    licensePlate={vehicle.license_plate}
                    canEdit={canEditBasic}
                    shopId={shop.id}
                    canDelete={
                      membership.role === "owner" &&
                      editorVersions.has(vehicle.id)
                    }
                    lastEditedAt={editorVersions.get(vehicle.id) ?? null}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y rounded-xl border bg-card lg:hidden">
        {(vehicles ?? []).map((vehicle) => (
          <li key={vehicle.id} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="min-w-0">
              <h2 className="break-words font-semibold">
                <Link
                  href={`/inventory/${vehicle.id}`}
                  className="inline-flex min-h-11 items-center text-blue-700 hover:underline"
                >
                  {vehicle.brand?.name ?? "品牌資料不可用"}{" "}
                  {vehicle.model?.name ?? "車型資料不可用"}
                </Link>
              </h2>
              <p className="mt-2 break-words text-sm text-muted-foreground">
                車牌：{vehicle.license_plate}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-md bg-muted px-2 py-1 text-xs">
                  車籍：{vehicle.registration_status ?? "未設定"}
                </span>
                <span className="rounded-md bg-muted px-2 py-1 text-xs">
                  整備：{vehicle.preparation_status ?? "未設定"}
                </span>
              </div>
            </div>

            <div className="text-sm">
              <p>收購日：{vehicle.acquired_on}</p>
              <p className="mt-2">
                庫齡：{getStockAgeLabel(vehicle.acquired_on, today)}
              </p>
              <p className="mt-2 text-sm">
                最近編輯者：{editorNames.get(vehicle.id) ?? "未紀錄"}
              </p>
              <p className="mt-2 break-words text-muted-foreground">
                停放位置：{vehicle.parking_location ?? "未填寫"}
              </p>
            </div>

            <div className="text-sm text-muted-foreground">
              <p>出廠年份：{vehicle.manufacture_year ?? "未填寫"}</p>
              <p className="mt-2">
                排氣量：
                {vehicle.displacement_cc == null
                  ? "未填寫"
                  : `${vehicle.displacement_cc} cc`}
                {" ／ "}
                里程：
                {vehicle.mileage_km == null
                  ? "未填寫"
                  : `${vehicle.mileage_km} km`}
              </p>
            </div>
            <div className="border-t pt-4 sm:col-span-2">
              <InventoryVehicleActions
                vehicleId={vehicle.id}
                licensePlate={vehicle.license_plate}
                canEdit={canEditBasic}
                shopId={shop.id}
                canDelete={
                  membership.role === "owner" &&
                  editorVersions.has(vehicle.id)
                }
                lastEditedAt={editorVersions.get(vehicle.id) ?? null}
              />
            </div>
          </li>
        ))}
      </ul>

      <nav aria-label="庫存分頁" className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {page > 1 ? (
          <Link href={pageHref(page - 1)} className={pageLinkClass}>上一頁</Link>
        ) : (
          <span aria-disabled="true" className="px-4 text-sm text-muted-foreground">上一頁</span>
        )}

        <p className="text-sm text-muted-foreground">第 {page}／{totalPages} 頁</p>

        {page < totalPages ? (
          <Link href={pageHref(page + 1)} className={pageLinkClass}>下一頁</Link>
        ) : (
          <span aria-disabled="true" className="px-4 text-sm text-muted-foreground">下一頁</span>
        )}
      </nav>
    </section>
  );
}
function InventoryPageSize({
  pageSize,
  preparationStatus,
  brandId,
  brands,
  sortKey,
  stockAge,
}: {
  pageSize: number;
  preparationStatus: string;
  brandId: string;
  brands: BrandOption[];
  sortKey: string;
  stockAge: string;
}) {
  return (
    <InventoryFilterDialog formId="inventory-filter-form">
      <form
        id="inventory-filter-form"
        key={`${pageSize}-${preparationStatus}-${brandId}-${sortKey}-${stockAge}`}
        action="/inventory"
        method="get"
        className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-4"
      >
        <input type="hidden" name="page" value="1" />
        <label htmlFor="inventory-sort" className="text-sm">
          排序
        </label>

        <select
          id="inventory-sort"
          name="sort"
          defaultValue={sortKey}
          className="min-h-11 rounded-lg border bg-background px-3 text-base"
        >
          {inventorySortOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <label htmlFor="inventory-brand" className="text-sm">
          品牌
        </label>

        <select
          id="inventory-brand"
          name="brandId"
          defaultValue={brandId}
          className="min-h-11 rounded-lg border bg-background px-3 text-base"
        >
          <option value="">全部品牌</option>
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}{brand.is_active ? "" : "（已停用）"}
            </option>
          ))}
        </select>
        <label htmlFor="inventory-preparation" className="text-sm">
          整備狀態
        </label>

        <select
          id="inventory-preparation"
          name="preparationStatus"
          defaultValue={preparationStatus}
          className="min-h-11 rounded-lg border bg-background px-3 text-base"
        >
          <option value="">全部整備狀態</option>
          {PREPARATION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
          <option value="unset">未設定</option>
        </select>
        <label htmlFor="inventory-stock-age" className="text-sm">
          庫齡
        </label>

        <select
          id="inventory-stock-age"
          name="stockAge"
          defaultValue={stockAge}
          className="min-h-11 rounded-lg border bg-background px-3 text-base"
        >
          {stockAgeOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <label htmlFor="inventory-page-size" className="text-sm">
          每頁筆數
        </label>

        <input
          id="inventory-page-size"
          name="pageSize"
          type="number"
          min={1}
          max={100}
          step={1}
          required
          defaultValue={pageSize}
          className="min-h-11 w-24 rounded-lg border bg-background px-3 text-base"
        />
      </form>
    </InventoryFilterDialog>
  );
}