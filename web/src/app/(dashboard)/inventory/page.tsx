import Link from "next/link";
import { Suspense } from "react";
import {
  canCreateVehicle,
  getSalesPageAccess,
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";
import {
  getTaipeiToday,
  shiftCalendarDate,
  getStockAgeLabel,
} from "@/lib/vehicle-stock-age";
import { InventoryFilterDialog } from "@/components/inventory-filter-dialog";
import { InventoryVehicleActions } from "@/components/inventory-vehicle-actions";
import Form from "next/form";
import { Search, ChevronDown } from "lucide-react";
import { PageLoading } from "@/components/page-loading";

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
  {
    value: "price_desc",
    label: "售價高到低",
    column: "expected_price",
    ascending: false,
  },
  {
    value: "price_asc",
    label: "售價低到高",
    column: "expected_price",
    ascending: true,
  },
] as const;
type InventorySortOption = (typeof inventorySortOptions)[number];
type InventorySortKey = InventorySortOption["value"];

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
  brandId?: string | string[];
  sort?: string | string[];
  stockAge?: string | string[];
  q?: string | string[];
  listing?: string | string[];
  minPrice?: string | string[];
  maxPrice?: string | string[];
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
  expected_price: number | string | null;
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

        <Suspense fallback={<PageLoading label="載入庫存中…" />}>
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
  const canRegisterSale =
    (await getSalesPageAccess()) === "edit";

  if (basicAccess === "none") {
    return (
      <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
        此帳號沒有查看車輛基本資料的權限，請聯絡車行老闆。
      </p>
    );
  }
  const [
    additionalAccess,
    pricingAccess,
    costsAccess,
    photosAccess,
  ] = await Promise.all([
    getVehiclePageAccess("additional"),
    getVehiclePageAccess("pricing"),
    getVehiclePageAccess("costs"),
    getVehiclePageAccess("photos"),
  ]);

  const canEditVehicle =
    canEditBasic ||
    additionalAccess === "edit" ||
    pricingAccess === "edit" ||
    costsAccess === "edit" ||
    photosAccess === "edit";

  const canViewAdditional = additionalAccess !== "none";
  const canViewPricing = pricingAccess !== "none";

  function additionalValue(
    value: string | number | null,
    unit = ""
  ) {
    if (!canViewAdditional) return "無權查看";
    if (value === null) return "未填寫";

    return `${value}${unit}`;
  }

  function priceLabel(value: string | number | null) {
    if (!canViewPricing) return "無權查看";
    if (value === null) return "未設定";

    const match = String(value).match(
      /^(\d{1,12})(?:\.(\d{1,2}))?$/
    );

    if (!match) return "價格格式異常";

    const integer = match[1].replace(
      /\B(?=(\d{3})+(?!\d))/g,
      ","
    );
    const fraction = (match[2] ?? "").replace(/0+$/, "");

    return `NT$ ${integer}${fraction ? `.${fraction}` : ""}`;
  }
  const params = await searchParams;
  function normalizePrice(value: unknown): string | null {
    if (value === undefined) return "";
    if (typeof value !== "string") return null;

    const text = value.trim();
    if (text === "") return "";

    return /^\d{1,12}(\.\d{1,2})?$/.test(text) &&
      Number(text) < 1000000000000
      ? text
      : null;
  }

  const minPrice = canViewPricing
    ? normalizePrice(params.minPrice)
    : "";

  const maxPrice = canViewPricing
    ? normalizePrice(params.maxPrice)
    : "";

  if (
    minPrice === null ||
    maxPrice === null ||
    (
      minPrice !== "" &&
      maxPrice !== "" &&
      Number(minPrice) > Number(maxPrice)
    )
  ) {
    return (
      <section className="mt-6 rounded-xl border bg-card p-6">
        <p role="alert" className="text-sm text-destructive">
          售價須為非負數、最多兩位小數且小於一兆，最低價不可大於最高價。
        </p>
        <Link
          href="/inventory"
          className="mt-4 inline-flex min-h-11 items-center text-sm underline"
        >
          返回庫存重新設定
        </Link>
      </section>
    );
  }
  const listing =
    params.listing === "listed" ? "listed" : "unlisted";
  const q =
    typeof params.q === "string"
      ? params.q.trim().slice(0, 100)
      : "";

  const searchPattern = q
    ? `%${q.replace(/[\\%_]/g, "\\$&")}%`
    : "";
  const requestedSort =
    typeof params.sort === "string" ? params.sort : "acquired_desc";

  const availableSortOptions = inventorySortOptions.filter(
    (option) => {
      if (
        option.column === "manufacture_year" &&
        !canViewAdditional
      ) {
        return false;
      }

      if (
        option.column === "expected_price" &&
        !canViewPricing
      ) {
        return false;
      }

      return true;
    }
  );

  const sortOption =
    availableSortOptions.find(
      (option) => option.value === requestedSort
    ) ?? availableSortOptions[0];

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
  function buildCountQuery(isListed: boolean) {
    let query = supabase
      .from("vehicle_inventory")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shop.id)
      .eq("is_listed", isListed);

    if (brandId) {
      query = query.eq("brand_id", brandId);
    }

    if (acquiredFrom) {
      query = query.gte("acquired_on", acquiredFrom);
    }

    if (acquiredTo) {
      query = query.lte("acquired_on", acquiredTo);
    }

    if (searchPattern) {
      query = query.ilike("search_text", searchPattern);
    }
    if (minPrice !== "") {
      query = query.gte("expected_price", minPrice);
    }

    if (maxPrice !== "") {
      query = query.lte("expected_price", maxPrice);
    }
    return query;
  }

  const [unlistedResult, listedResult] = await Promise.all([
    buildCountQuery(false),
    buildCountQuery(true),
  ]);

  if (unlistedResult.error || listedResult.error) {
    throw new Error("無法讀取庫存數量，請稍後再試。");
  }

  const unlistedCount = unlistedResult.count ?? 0;
  const listedCount = listedResult.count ?? 0;

  const total =
    listing === "listed" ? listedCount : unlistedCount;
  function listingHref(target: "unlisted" | "listed") {
    const query = new URLSearchParams({
      listing: target,
      page: "1",
      pageSize: String(pageSize),
      sort: sortKey,
    });

    if (q) query.set("q", q);
    if (brandId) query.set("brandId", brandId);
    if (stockAge) query.set("stockAge", stockAge);
    if (typeof minPrice === "string" && minPrice !== "") {
      query.set("minPrice", minPrice);
    }

    if (typeof maxPrice === "string" && maxPrice !== "") {
      query.set("maxPrice", maxPrice);
    }
    return `/inventory?${query.toString()}`;
  }

  const listingTabs = (
    <nav
      aria-label="庫存上架分類"
      className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
    >
      <Link
        href={listingHref("unlisted")}
        aria-current={listing === "unlisted" ? "page" : undefined}
        className={`flex min-h-12 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${listing === "unlisted"
          ? "bg-card text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
          }`}
      >
        未上架
        <span className="text-xs text-muted-foreground">
          {unlistedCount}
        </span>
      </Link>

      <Link
        href={listingHref("listed")}
        aria-current={listing === "listed" ? "page" : undefined}
        className={`flex min-h-12 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${listing === "listed"
          ? "bg-card text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
          }`}
      >
        已上架
        <span className="text-xs text-muted-foreground">
          {listedCount}
        </span>
      </Link>
    </nav>
  );
  const searchForm = (
    <Form
      action="/inventory"
      className="mb-4 flex items-center gap-2 rounded-xl border bg-card p-2"
    >
      <input type="hidden" name="page" value="1" />
      <input type="hidden" name="listing" value={listing} />
      <input type="hidden" name="pageSize" value={pageSize} />
      <input type="hidden" name="brandId" value={brandId} />
      <input type="hidden" name="sort" value={sortKey} />
      <input type="hidden" name="stockAge" value={stockAge} />
      <input type="hidden" name="minPrice" value={minPrice} />
      <input type="hidden" name="maxPrice" value={maxPrice} />

      <Search
        aria-hidden="true"
        className="ml-2 size-5 shrink-0 text-muted-foreground"
      />

      <input
        key={q}
        name="q"
        type="search"
        aria-label="搜尋車牌、品牌或車型"
        placeholder="搜尋車牌、品牌、車型"
        maxLength={100}
        defaultValue={q}
        className="min-h-11 min-w-0 flex-1 bg-transparent px-2 outline-none"
      />

      <button
        type="submit"
        className="min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
      >
        搜尋
      </button>
    </Form>
  );

  if (total === 0) {
    return (
      <section className="mt-6">
        {searchForm}
        {listingTabs}
        <InventoryPageSize
          listing={listing}
          pageSize={pageSize}
          brandId={brandId}
          brands={brands}
          sortKey={sortKey}
          stockAge={stockAge}
          q={q}
          sortOptions={availableSortOptions}
          minPrice={minPrice}
          maxPrice={maxPrice}
          canViewPricing={canViewPricing}
        />
        <p className="mt-4 rounded-xl border bg-card p-6 text-muted-foreground">
          {q || brandId || stockAge || minPrice !== "" || maxPrice !== ""
            ? "沒有符合條件的車輛。"
            : listing === "listed"
              ? "目前沒有已上架車輛。"
              : "目前沒有未上架車輛。"}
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

  function pageHref(
    targetPage: number,
    targetSort: InventorySortKey = sortKey
  ) {
    const query = new URLSearchParams({
      page: String(targetPage),
      pageSize: String(pageSize),
    });

    if (brandId) {
      query.set("brandId", brandId);
    }
    query.set("sort", targetSort);
    if (stockAge) {
      query.set("stockAge", stockAge);
    }
    if (q) {
      query.set("q", q);
    }
    query.set("listing", listing);
    if (typeof minPrice === "string" && minPrice !== "") {
      query.set("minPrice", minPrice);
    }

    if (typeof maxPrice === "string" && maxPrice !== "") {
      query.set("maxPrice", maxPrice);
    }
    return `/inventory?${query.toString()}`;
  }
  function sortableHeader(
    label: string,
    descending: InventorySortKey,
    ascending: InventorySortKey,
    enabled = true
  ) {
    const isActive =
      sortKey === descending || sortKey === ascending;

    const isDescending = sortKey === descending;

    const nextSort =
      isDescending ? ascending : descending;

    return (
      <th
        scope="col"
        aria-sort={
          isActive
            ? isDescending
              ? "descending"
              : "ascending"
            : "none"
        }
        className="whitespace-nowrap px-4 py-4 font-medium"
      >
        {enabled ? (
          <Link
            href={pageHref(1, nextSort)}
            aria-label={`${label}，切換為${nextSort === descending ? "由高到低" : "由低到高"
              }排序`}
            className={`inline-flex min-h-11 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 ${isActive
              ? "text-blue-700"
              : "hover:text-foreground"
              }`}
          >
            {label}
            <span aria-hidden="true">
              {isActive ? (isDescending ? "↓" : "↑") : "↕"}
            </span>
          </Link>
        ) : (
          label
        )}
      </th>
    );
  }

  let vehicleQuery = supabase
    .from("vehicle_inventory")
    .select(`
      id,
      license_plate,
      acquired_on,
      parking_location,
      manufacture_year,
      displacement_cc,
      mileage_km,
      brand,
      model,
registration_status,
expected_price
    `)
    .eq("shop_id", shop.id)
    .eq("is_listed", listing === "listed");

  if (brandId) {
    vehicleQuery = vehicleQuery.eq("brand_id", brandId);
  }
  if (acquiredFrom) {
    vehicleQuery = vehicleQuery.gte("acquired_on", acquiredFrom);
  }
  if (acquiredTo) {
    vehicleQuery = vehicleQuery.lte("acquired_on", acquiredTo);
  }
  if (searchPattern) {
    vehicleQuery = vehicleQuery.ilike("search_text", searchPattern);
  }
  if (minPrice !== "") {
    vehicleQuery = vehicleQuery.gte("expected_price", minPrice);
  }

  if (maxPrice !== "") {
    vehicleQuery = vehicleQuery.lte("expected_price", maxPrice);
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
      {searchForm}
      {listingTabs}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          符合條件共 {total} 筆車輛資料
        </p>
        <InventoryPageSize
          listing={listing}
          pageSize={pageSize}
          brandId={brandId}
          brands={brands}
          sortKey={sortKey}
          stockAge={stockAge}
          q={q}
          sortOptions={availableSortOptions}
          minPrice={minPrice}
          maxPrice={maxPrice}
          canViewPricing={canViewPricing}
        />
      </div>
      <div className="hidden overflow-x-auto rounded-xl border bg-card lg:block">
        <table className="w-full min-w-[1280px] text-left text-sm">
          <caption className="sr-only">車輛庫存清單</caption>

          <thead className="border-b bg-muted/50 text-muted-foreground">
            <tr>
              {sortableHeader(
                "收購日",
                "acquired_desc",
                "acquired_asc"
              )}

              <th scope="col" className="px-4 py-4 font-medium">
                車牌
              </th>

              <th scope="col" className="px-4 py-4 font-medium">
                車輛
              </th>

              {sortableHeader(
                "售價",
                "price_desc",
                "price_asc",
                canViewPricing
              )}

              <th scope="col" className="px-4 py-4 font-medium">
                車籍
              </th>

              {sortableHeader(
                "年份",
                "year_desc",
                "year_asc",
                canViewAdditional
              )}

              {sortableHeader(
                "庫齡",
                "age_desc",
                "age_asc"
              )}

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
                <td className="whitespace-nowrap px-4 py-5">
                  {vehicle.acquired_on}
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  <Link
                    href={`/inventory/${vehicle.id}`}
                    className="inline-flex min-h-11 items-center rounded-md font-semibold text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    {vehicle.license_plate}
                  </Link>
                </td>

                <td className="min-w-48 px-4 py-5 font-medium">
                  {vehicle.brand?.name ?? "品牌資料不可用"}{" "}
                  {vehicle.model?.name ?? "車型資料不可用"}
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  {priceLabel(vehicle.expected_price)}
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  <span className="rounded-md bg-muted px-2 py-1 text-xs">
                    {additionalValue(vehicle.registration_status)}
                  </span>
                </td>

                <td className="whitespace-nowrap px-4 py-5">
                  {additionalValue(vehicle.manufacture_year)}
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
                    canEdit={canEditVehicle}
                    shopId={shop.id}
                    canDelete={
                      membership.role === "owner" &&
                      editorVersions.has(vehicle.id)
                    }
                    lastEditedAt={editorVersions.get(vehicle.id) ?? null}
                    canManageListing={membership.role === "owner"}
                    canRegisterSale={
                      canRegisterSale && editorVersions.has(vehicle.id)
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid gap-3 lg:hidden">
        {(vehicles ?? []).map((vehicle) => (
          <li
            key={vehicle.id}
            className="min-w-0 rounded-xl border bg-card p-4 sm:p-5"
          >
            <div className="min-w-0">
              <h2>
                <Link
                  href={`/inventory/${vehicle.id}`}
                  className="inline-flex min-h-11 max-w-full items-center rounded-md break-words text-lg font-bold text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  {vehicle.license_plate}
                </Link>
              </h2>

              <p className="break-words text-sm text-muted-foreground">
                {vehicle.brand?.name ?? "品牌資料不可用"}{" "}
                {vehicle.model?.name ?? "車型資料不可用"}
              </p>

              <p className="mt-3 text-sm">
                <span className="text-muted-foreground">
                  預計售價
                </span>
                <span className="ml-2 font-semibold">
                  {priceLabel(vehicle.expected_price)}
                </span>
              </p>
            </div>

            <details className="group mt-4 border-t">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md py-3 text-sm font-medium text-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">
                  展開資料與操作
                </span>

                <span className="hidden group-open:inline">
                  收合資料與操作
                </span>

                <ChevronDown
                  aria-hidden="true"
                  className="size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                />
              </summary>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-4 pt-2 text-sm">
                {[
                  {
                    label: "車籍",
                    value: additionalValue(vehicle.registration_status),
                  },
                  {
                    label: "收購日",
                    value: vehicle.acquired_on,
                  },
                  {
                    label: "庫齡",
                    value: getStockAgeLabel(vehicle.acquired_on, today),
                  },
                  {
                    label: "最近編輯者",
                    value: editorNames.get(vehicle.id) ?? "未紀錄",
                  },
                  {
                    label: "停放位置",
                    value: additionalValue(vehicle.parking_location),
                  },
                  {
                    label: "出廠年份",
                    value: additionalValue(vehicle.manufacture_year),
                  },
                  {
                    label: "排氣量",
                    value: additionalValue(vehicle.displacement_cc, " cc"),
                  },
                  {
                    label: "里程",
                    value: additionalValue(vehicle.mileage_km, " km"),
                  },
                ].map((field) => (
                  <div key={field.label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">
                      {field.label}
                    </dt>
                    <dd className="mt-1 break-words font-medium">
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 border-t pt-4">
                <InventoryVehicleActions
                  vehicleId={vehicle.id}
                  licensePlate={vehicle.license_plate}
                  canEdit={canEditVehicle}
                  shopId={shop.id}
                  canDelete={
                    membership.role === "owner" &&
                    editorVersions.has(vehicle.id)
                  }
                  lastEditedAt={editorVersions.get(vehicle.id) ?? null}
                  canManageListing={membership.role === "owner"}
                  canRegisterSale={
                    canRegisterSale && editorVersions.has(vehicle.id)
                  }
                />
              </div>
            </details>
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
  brandId,
  brands,
  sortKey,
  stockAge,
  q,
  listing,
  sortOptions,
  minPrice,
  maxPrice,
  canViewPricing,
}: {
  pageSize: number;
  brandId: string;
  brands: BrandOption[];
  sortKey: string;
  stockAge: string;
  q: string;
  listing: "unlisted" | "listed";
  sortOptions: ReadonlyArray<InventorySortOption>;
  minPrice: string;
  maxPrice: string;
  canViewPricing: boolean;
}) {
  return (
    <InventoryFilterDialog formId="inventory-filter-form">
      <form
        id="inventory-filter-form"
        key={`${pageSize}-${brandId}-${sortKey}-${stockAge}-${q}-${listing}-${minPrice}-${maxPrice}-${canViewPricing}`}
        action="/inventory"
        method="get"
        className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-4"
      >
        <input type="hidden" name="page" value="1" />
        <input type="hidden" name="q" value={q} />
        <input type="hidden" name="listing" value={listing} />
        <label htmlFor="inventory-sort" className="text-sm">
          排序
        </label>

        <select
          id="inventory-sort"
          name="sort"
          defaultValue={sortKey}
          className="min-h-11 rounded-lg border bg-background px-3 text-base"
        >
          {sortOptions.map((option) => (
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
        {canViewPricing && (
          <>
            <label htmlFor="inventory-min-price" className="text-sm">
              最低售價
            </label>

            <input
              id="inventory-min-price"
              name="minPrice"
              type="number"
              inputMode="decimal"
              min="0"
              max="999999999999.99"
              step="0.01"
              defaultValue={minPrice}
              placeholder="不限"
              className="min-h-11 min-w-0 rounded-lg border bg-background px-3 text-base"
            />

            <label htmlFor="inventory-max-price" className="text-sm">
              最高售價
            </label>

            <input
              id="inventory-max-price"
              name="maxPrice"
              type="number"
              inputMode="decimal"
              min="0"
              max="999999999999.99"
              step="0.01"
              defaultValue={maxPrice}
              placeholder="不限"
              className="min-h-11 min-w-0 rounded-lg border bg-background px-3 text-base"
            />
          </>
        )}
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