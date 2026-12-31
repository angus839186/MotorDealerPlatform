import Link from "next/link";
import Form from "next/form";
import { Suspense } from "react";
import { Search, ChevronDown } from "lucide-react";
import {
    getSalesPageAccess,
    requireShopAccess,
} from "@/lib/shop-access";
import { PageLoading } from "@/components/page-loading";
import { SalesFilterDialog } from "@/components/sales-filter-dialog";
import { SaleRowActions } from "@/components/sale-row-actions";

type SearchParams = {
    status?: string | string[];
    q?: string | string[];
    page?: string | string[];
    pageSize?: string | string[];
    sort?: string | string[];
    brandId?: string | string[];
    minPrice?: string | string[];
    maxPrice?: string | string[];
    soldFrom?: string | string[];
    soldTo?: string | string[];
};

type Props = {
    searchParams: Promise<SearchParams>;
};

type SaleRow = {
    id: string;
    vehicle_id: string;
    sold_on: string;
    actual_price: number | string;
    status: "pending" | "delivered";
    license_plate: string;
    brand_name: string | null;
    model_name: string | null;
    registration_status: string | null;
    manufacture_year: number | null;
    editor_name: string;
    version: number | string;
};
const salesSortOptions = [
    {
        value: "sold_desc",
        label: "最近成交",
        column: "sold_on",
        ascending: false,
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
        value: "price_desc",
        label: "成交價高到低",
        column: "actual_price",
        ascending: false,
    },
    {
        value: "price_asc",
        label: "成交價低到高",
        column: "actual_price",
        ascending: true,
    },
] as const;

const linkClass =
    "inline-flex min-h-11 items-center justify-center rounded-lg border bg-card px-4 text-sm hover:bg-muted";

function filterText(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

function validPriceFilter(value: string): boolean {
    return value === "" || (
        /^\d{1,12}(\.\d{1,2})?$/.test(value) &&
        Number(value) < 1000000000000
    );
}

function validDateFilter(value: string): boolean {
    if (value === "") return true;

    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.startsWith("0000-")
    ) {
        return false;
    }

    const timestamp = Date.parse(`${value}T00:00:00Z`);

    return Number.isFinite(timestamp) &&
        new Date(timestamp).toISOString().slice(0, 10) === value;
}

function positiveInteger(
    value: string | string[] | undefined,
    fallback: number,
    maximum: number
) {
    if (typeof value !== "string" || !/^\d+$/.test(value)) {
        return fallback;
    }

    const number = Number(value);

    return Number.isSafeInteger(number) &&
        number >= 1 &&
        number <= maximum
        ? number
        : fallback;
}

function priceLabel(value: number | string) {
    const number = Number(value);

    if (!Number.isFinite(number) || number < 0) {
        return "價格資料異常";
    }

    return `NT$ ${number.toLocaleString("zh-TW", {
        maximumFractionDigits: 2,
    })}`;
}

function vehicleLabel(sale: SaleRow) {
    return [
        sale.brand_name ?? "品牌資料不可用",
        sale.model_name ?? "車型資料不可用",
    ].join(" ");
}

export default function SalesPage({ searchParams }: Props) {
    return (
        <main className="flex-1 bg-muted/40 p-4 sm:p-8">
            <div className="mx-auto max-w-7xl">
                <h1 className="text-2xl font-bold">銷售管理</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                    管理成交車輛與交車狀態。
                </p>

                <Suspense
                    fallback={<PageLoading label="載入銷售資料中…" />}
                >
                    <SalesList searchParams={searchParams} />
                </Suspense>
            </div>
        </main>
    );
}

async function SalesList({ searchParams }: Props) {
    const { supabase, shop } = await requireShopAccess();
    const access = await getSalesPageAccess();

    if (access === "none") {
        return (
            <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
                此帳號沒有銷售管理的查看權限，請聯絡車行老闆。
            </p>
        );
    }

    const params = await searchParams;
    const sortOption =
        salesSortOptions.find(
            (option) => option.value === params.sort
        ) ?? salesSortOptions[0];

    const sortKey = sortOption.value;

    const status =
        params.status === "delivered" ? "delivered" : "pending";

    const q =
        typeof params.q === "string"
            ? params.q.trim().slice(0, 100)
            : "";

    const pageSize = positiveInteger(params.pageSize, 20, 100);
    const requestedPage = positiveInteger(params.page, 1, 1000000);
    const filters = {
        brandId: filterText(params.brandId),
        minPrice: filterText(params.minPrice),
        maxPrice: filterText(params.maxPrice),
        soldFrom: filterText(params.soldFrom),
        soldTo: filterText(params.soldTo),
    };

    const { data: brands, error: brandsError } = await supabase
        .from("vehicle_brands")
        .select("id, name")
        .eq("shop_id", shop.id)
        .order("name")
        .returns<{ id: string; name: string }[]>();

    if (brandsError || !brands) {
        throw new Error("無法讀取品牌選項，請稍後再試。");
    }

    const invalidFilters =
        (
            filters.brandId !== "" &&
            !brands.some((brand) => brand.id === filters.brandId)
        ) ||
        !validPriceFilter(filters.minPrice) ||
        !validPriceFilter(filters.maxPrice) ||
        !validDateFilter(filters.soldFrom) ||
        !validDateFilter(filters.soldTo) ||
        (
            filters.minPrice !== "" &&
            filters.maxPrice !== "" &&
            Number(filters.minPrice) > Number(filters.maxPrice)
        ) ||
        (
            filters.soldFrom !== "" &&
            filters.soldTo !== "" &&
            filters.soldFrom > filters.soldTo
        );

    if (invalidFilters) {
        return (
            <section className="mt-6 space-y-4 rounded-xl border bg-card p-6">
                <p role="alert" className="text-sm text-destructive">
                    篩選條件無效，請確認品牌、價格及日期區間。
                </p>
                <Link href="/sales" className={linkClass}>
                    清除條件，返回銷售管理
                </Link>
            </section>
        );
    }

    const criteria: {
        column: string;
        operator: "eq" | "gte" | "lte";
        value: string;
    }[] = [
            { column: "brand_id", operator: "eq", value: filters.brandId },
            { column: "actual_price", operator: "gte", value: filters.minPrice },
            { column: "actual_price", operator: "lte", value: filters.maxPrice },
            { column: "sold_on", operator: "gte", value: filters.soldFrom },
            { column: "sold_on", operator: "lte", value: filters.soldTo },
        ];

    const searchPattern = q
        ? `%${q.replace(/[\\%_]/g, "\\$&")}%`
        : "";

    function filteredQuery(category: "pending" | "delivered") {
        let query = supabase
            .from("vehicle_sales_list")
            .select("id", { count: "exact" })
            .eq("shop_id", shop.id)
            .eq("status", category);

        if (searchPattern) {
            query = query.ilike("search_text", searchPattern);
        }
        for (const criterion of criteria) {
            if (criterion.value !== "") {
                query = query.filter(
                    criterion.column,
                    criterion.operator,
                    criterion.value
                );
            }
        }
        return query.limit(1);
    }

    const [pendingResult, deliveredResult] = await Promise.all([
        filteredQuery("pending"),
        filteredQuery("delivered"),
    ]);

    if (
        pendingResult.error ||
        deliveredResult.error ||
        pendingResult.count === null ||
        deliveredResult.count === null
    ) {
        console.error("[MotoStock] Sales counts failed", {
            pendingCode: pendingResult.error?.code ?? null,
            deliveredCode: deliveredResult.error?.code ?? null,
        });

        throw new Error("無法讀取銷售數量，請稍後再試。");
    }

    const pendingCount = pendingResult.count;
    const deliveredCount = deliveredResult.count;
    const total =
        status === "pending" ? pendingCount : deliveredCount;

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const from = (page - 1) * pageSize;

    let rowsQuery = supabase
        .from("vehicle_sales_list")
        .select(`
      id,
      vehicle_id,
      sold_on,
      actual_price,
      status,
      license_plate,
      brand_name,
      model_name,
      registration_status,
      manufacture_year,
      editor_name,
      version
    `)
        .eq("shop_id", shop.id)
        .eq("status", status);

    if (searchPattern) {
        rowsQuery = rowsQuery.ilike("search_text", searchPattern);
    }
    for (const criterion of criteria) {
        if (criterion.value !== "") {
            rowsQuery = rowsQuery.filter(
                criterion.column,
                criterion.operator,
                criterion.value
            );
        }
    }
    const { data, error } = await rowsQuery
        .order(sortOption.column, {
            ascending: sortOption.ascending,
            nullsFirst: false,
        })
        .order("id")
        .range(from, from + pageSize - 1)
        .returns<SaleRow[]>();

    if (error || !data) {
        console.error("[MotoStock] Sales list failed", {
            code: error?.code ?? null,
        });

        throw new Error("無法讀取銷售清單，請稍後再試。");
    }

    const sales = data;
    function renderSaleActions(sale: SaleRow) {
        return (
            <SaleRowActions
                shopId={shop.id}
                saleId={sale.id}
                licensePlate={sale.license_plate}
                status={sale.status}
                version={sale.version}
                canEdit={access === "edit"}
            />
        );
    }

    function href(
        changes: Record<string, string | number>
    ) {
        const next = new URLSearchParams({
            ...filters,
            status,
            q,
            sort: sortKey,
            page: String(page),
            pageSize: String(pageSize),
        });

        Object.entries(changes).forEach(([key, value]) => {
            next.set(key, String(value));
        });

        if (!q) next.delete("q");

        return `/sales?${next.toString()}`;
    }

    function categoryLink(
        category: "pending" | "delivered",
        label: string,
        count: number
    ) {
        const active = status === category;

        return (
            <Link
                href={href({ status: category, page: 1 })}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium ${active
                    ? "bg-card text-blue-700 shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                    }`}
            >
                {label}
                <span className="text-xs">{count}</span>
            </Link>
        );
    }

    return (
        <section className="mt-6 space-y-4">
            <Form
                action="/sales"
                className="flex items-center gap-2 rounded-xl border bg-card p-2"
            >
                <input type="hidden" name="status" value={status} />
                <input type="hidden" name="pageSize" value={pageSize} />
                <input type="hidden" name="sort" value={sortKey} />

                {Object.entries(filters).map(([name, value]) => (
                    <input
                        key={name}
                        type="hidden"
                        name={name}
                        value={value}
                    />
                ))}

                <label htmlFor="sales-search" className="sr-only">
                    搜尋車牌、品牌、車型
                </label>

                <Search
                    aria-hidden="true"
                    className="ml-2 size-5 shrink-0 text-muted-foreground"
                />

                <input
                    id="sales-search"
                    key={q}
                    name="q"
                    type="search"
                    defaultValue={q}
                    maxLength={100}
                    placeholder="搜尋車牌、品牌、車型"
                    className="min-h-11 min-w-0 flex-1 bg-transparent px-1 text-base outline-none"
                />

                <button
                    type="submit"
                    className="min-h-11 shrink-0 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
                >
                    搜尋
                </button>
            </Form>

            <nav
                aria-label="銷售分類"
                className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
            >
                {categoryLink("pending", "未交車", pendingCount)}
                {categoryLink("delivered", "已交車", deliveredCount)}
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                    符合條件共 {total} 筆成交資料
                </p>

                <SalesFilterDialog
                    key={JSON.stringify({
                        ...filters,
                        status,
                        q,
                        pageSize,
                        sortKey,
                    })}
                    status={status}
                    q={q}
                    pageSize={pageSize}
                    sort={sortKey}
                    {...filters}
                    brands={brands}
                    sortOptions={salesSortOptions}
                />
            </div>

            {sales.length === 0 ? (
                <div className="rounded-xl border bg-card px-6 py-12 text-center text-muted-foreground">
                    目前沒有符合條件的成交資料。
                </div>
            ) : (
                <>
                    <div className="hidden overflow-x-auto rounded-xl border bg-card lg:block">
                        <table className="w-full min-w-[1050px] text-left text-sm">
                            <caption className="sr-only">
                                {status === "pending" ? "未交車" : "已交車"}銷售清單
                            </caption>

                            <thead className="bg-muted/50 text-muted-foreground">
                                <tr>
                                    {[
                                        "成交日",
                                        "車輛",
                                        "車牌",
                                        "成交價",
                                        "車籍",
                                        "年份",
                                        "最近編輯者",
                                        "操作",
                                    ].map((title) => {
                                        const sortPrefix =
                                            title === "年份"
                                                ? "year"
                                                : title === "成交價"
                                                    ? "price"
                                                    : null;

                                        const active =
                                            sortPrefix !== null &&
                                            sortKey.startsWith(`${sortPrefix}_`);

                                        const ascending = active && sortOption.ascending;

                                        const nextSort = sortPrefix
                                            ? `${sortPrefix}_${active && !ascending ? "asc" : "desc"}`
                                            : null;

                                        return (
                                            <th
                                                key={title}
                                                scope="col"
                                                aria-sort={
                                                    active
                                                        ? ascending
                                                            ? "ascending"
                                                            : "descending"
                                                        : undefined
                                                }
                                                className="whitespace-nowrap px-4 py-4 font-medium"
                                            >
                                                {nextSort ? (
                                                    <Link
                                                        href={href({ sort: nextSort, page: 1 })}
                                                        aria-label={`${title}，切換為${nextSort.endsWith("_asc") ? "低到高" : "高到低"
                                                            }`}
                                                        className={`inline-flex min-h-11 items-center gap-2 rounded focus-visible:outline-2 focus-visible:outline-offset-2 ${active ? "text-blue-700" : "hover:text-foreground"
                                                            }`}
                                                    >
                                                        {title}
                                                        <span aria-hidden="true">
                                                            {active ? (ascending ? "↑" : "↓") : "↕"}
                                                        </span>
                                                    </Link>
                                                ) : (
                                                    title
                                                )}
                                            </th>
                                        );
                                    })}
                                </tr>
                            </thead>

                            <tbody className="divide-y">
                                {sales.map((sale) => (
                                    <tr key={sale.id}>
                                        <td className="whitespace-nowrap px-4 py-5">
                                            {sale.sold_on}
                                        </td>
                                        <td className="px-4 py-5">
                                            {vehicleLabel(sale)}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-5 font-semibold">
                                            {sale.license_plate}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-5">
                                            {priceLabel(sale.actual_price)}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-5">
                                            {sale.registration_status ?? "未填寫"}
                                        </td>
                                        <td className="px-4 py-5">
                                            {sale.manufacture_year ?? "未填寫"}
                                        </td>
                                        <td className="px-4 py-5">
                                            {sale.editor_name}
                                        </td>
                                        <td className="px-4 py-5">
                                            {renderSaleActions(sale)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="divide-y rounded-xl border bg-card lg:hidden">
                        {sales.map((sale) => (
                            <article key={sale.id} className="p-4">
                                <h2 className="break-words font-semibold">
                                    {sale.license_plate}
                                </h2>

                                <p className="mt-2 break-words text-sm text-muted-foreground">
                                    {vehicleLabel(sale)}
                                </p>

                                <p className="mt-2 text-sm font-medium">
                                    成交價：{priceLabel(sale.actual_price)}
                                </p>

                                <details className="group mt-4 border-t pt-3">
                                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm [&::-webkit-details-marker]:hidden">
                                        展開成交資料
                                        <ChevronDown
                                            aria-hidden="true"
                                            className="size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                                        />
                                    </summary>

                                    <dl className="mt-2 space-y-2 text-sm">
                                        {[
                                            ["成交日", sale.sold_on],
                                            ["車籍", sale.registration_status ?? "未填寫"],
                                            ["年份", sale.manufacture_year ?? "未填寫"],
                                            ["最近編輯者", sale.editor_name],
                                        ].map(([label, value]) => (
                                            <div key={label} className="flex gap-3">
                                                <dt className="shrink-0 text-muted-foreground">
                                                    {label}
                                                </dt>
                                                <dd className="min-w-0 break-words">
                                                    {value}
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>
                                    <div className="mt-4 border-t pt-4">
                                        {renderSaleActions(sale)}
                                    </div>
                                </details>
                            </article>
                        ))}
                    </div>
                </>
            )}

            <nav
                aria-label="銷售清單分頁"
                className="flex items-center justify-between gap-3"
            >
                {page > 1 ? (
                    <Link href={href({ page: page - 1 })} className={linkClass}>
                        上一頁
                    </Link>
                ) : (
                    <span className="px-4 text-sm text-muted-foreground">
                        上一頁
                    </span>
                )}

                <span className="text-sm text-muted-foreground">
                    第 {page}／{totalPages} 頁
                </span>

                {page < totalPages ? (
                    <Link href={href({ page: page + 1 })} className={linkClass}>
                        下一頁
                    </Link>
                ) : (
                    <span className="px-4 text-sm text-muted-foreground">
                        下一頁
                    </span>
                )}
            </nav>
        </section>
    );
}