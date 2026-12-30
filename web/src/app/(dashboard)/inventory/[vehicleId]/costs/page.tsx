import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
    getVehiclePageAccess,
    requireShopAccess,
} from "@/lib/shop-access";
import { VehicleCostForm } from "@/components/vehicle-cost-form";
import { VehicleCostEditor } from "@/components/vehicle-cost-editor";
import { VehicleDetailHeaderLoader } from "@/components/vehicle-detail-header";

type Props = {
    params: Promise<{ vehicleId: string }>;
    searchParams: Promise<{ page?: string | string[] }>;
};

type CostRow = {
    id: string;
    title: string;
    amount: number | string;
};
type CostSummary = {
    vehicle_id: string;
    cost_count: string;
    total_amount: string;
    last_edited_at: string | null;
};

function isCostSummary(value: unknown): value is CostSummary {
    if (typeof value !== "object" || value === null) return false;

    return (
        "vehicle_id" in value &&
        typeof value.vehicle_id === "string" &&
        "cost_count" in value &&
        typeof value.cost_count === "string" &&
        /^\d+$/.test(value.cost_count) &&
        Number.isSafeInteger(Number(value.cost_count)) &&
        "total_amount" in value &&
        typeof value.total_amount === "string" &&
        /^\d+(\.\d{1,2})?$/.test(value.total_amount) &&
        "last_edited_at" in value &&
        (
            value.last_edited_at === null ||
            typeof value.last_edited_at === "string"
        )
    );
}

function formatCostTotal(value: string) {
    const [whole, fraction = ""] = value.split(".");
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const decimal = fraction.replace(/0+$/, "");

    return `NT$${grouped}${decimal ? `.${decimal}` : ""}`;
}

const moneyFormat = new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: "TWD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

const linkClass =
    "inline-flex min-h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted";

export default function VehicleCostsPage(props: Props) {
    return (
        <main className="flex-1 bg-muted/40 p-4 sm:p-8">
            <div className="mx-auto max-w-6xl">
                <Link href="/inventory" className={linkClass}>
                    ← 返回庫存管理
                </Link>

                <Suspense
                    fallback={
                        <p className="mt-6 text-sm text-muted-foreground">
                            載入車輛標題中…
                        </p>
                    }
                >
                    <VehicleDetailHeaderLoader params={props.params} />
                </Suspense>

                <Suspense
                    fallback={
                        <p className="mt-6 text-muted-foreground">
                            載入成本中…
                        </p>
                    }
                >
                    <VehicleCostsContent {...props} />
                </Suspense>
            </div>
        </main>
    );
}

async function VehicleCostsContent({
    params,
    searchParams,
}: Props) {
    const { supabase, shop } = await requireShopAccess();

    const costsAccess = await getVehiclePageAccess("costs");
    const canEditCosts = costsAccess === "edit";

    if (costsAccess === "none") {
        return (
            <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
                此帳號沒有查看成本的權限，請聯絡車行老闆。
            </p>
        );
    }

    const { vehicleId } = await params;

    if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            vehicleId
        )
    ) {
        notFound();
    }

    const { data: summary, error: summaryError } = await supabase.rpc(
        "get_vehicle_cost_summary",
        {
            p_shop_id: shop.id,
            p_vehicle_id: vehicleId,
        }
    );

    if (summaryError) {
        throw new Error("無法讀取成本摘要，請稍後再試。");
    }

    if (summary === null) {
        notFound();
    }

    if (!isCostSummary(summary)) {
        throw new Error("成本摘要格式不正確，請稍後再試。");
    }

    if (summary.vehicle_id.toLowerCase() !== vehicleId.toLowerCase()) {
        notFound();
    }

    const query = await searchParams;
    const requestedPage = Number(
        typeof query.page === "string" ? query.page : "1"
    );

    const pageSize = 20;
    const total = Number(summary.cost_count);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    const page =
        Number.isSafeInteger(requestedPage) && requestedPage > 0
            ? Math.min(requestedPage, totalPages)
            : 1;

    const from = (page - 1) * pageSize;

    const { data: costs, error } = await supabase
        .from("vehicle_costs")
        .select("id, title, amount")
        .eq("shop_id", shop.id)
        .eq("vehicle_id", vehicleId)
        .order("created_at")
        .order("id")
        .range(from, from + pageSize - 1)
        .returns<CostRow[]>();

    if (error) {
        throw new Error("無法讀取成本資料，請稍後再試。");
    }

    const canViewBasic =
        (await getVehiclePageAccess("basic")) !== "none";
    const canViewPricing =
        (await getVehiclePageAccess("pricing")) !== "none";

    const pageHref = (targetPage: number) =>
        `/inventory/${vehicleId}/costs?page=${targetPage}`;

    return (

        <section className="mt-6 rounded-xl border bg-card p-6">
            <nav
                aria-label="車輛分頁"
                className="mb-6 flex flex-wrap gap-2 border-b pb-4"
            >
                {canViewBasic && (
                    <Link href={`/inventory/${vehicleId}`} className={linkClass}>
                        概況
                    </Link>
                )}

                <span
                    aria-current="page"
                    className="inline-flex min-h-11 items-center rounded-lg bg-blue-50 px-4 text-sm font-medium text-blue-700"
                >
                    成本
                </span>
                {canViewPricing && (
                    <Link
                        href={`/inventory/${vehicleId}/pricing`}
                        className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted"
                    >
                        售價
                    </Link>
                )}
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-lg font-semibold">成本明細</h2>

                    {canEditCosts && canViewBasic && (
                        <Link
                            href={`/inventory/${vehicleId}/edit#costs-edit`}
                            className={linkClass}
                        >
                            前往編輯頁
                        </Link>
                    )}
                </div>
                <p className="text-sm text-muted-foreground">
                    共 {total} 筆成本
                </p>
            </div>
            <dl className="mt-5 rounded-lg bg-muted/50 p-4">
                <dt className="text-sm text-muted-foreground">
                    已登錄成本合計
                </dt>
                <dd className="mt-2 break-words text-2xl font-semibold tabular-nums">
                    {formatCostTotal(summary.total_amount)}
                </dd>
            </dl>

            {total === 0 ? (
                <p className="mt-6 text-muted-foreground">
                    尚未填寫成本。
                </p>
            ) : (
                <ul className="mt-6 divide-y rounded-lg border">
                    {(costs ?? []).map((cost) => (
                        <li
                            key={cost.id}
                            className="flex flex-wrap items-start justify-between gap-3 p-4"
                        >
                            <p className="min-w-0 flex-1 break-words font-medium">
                                {cost.title}
                            </p>
                            <div className="flex shrink-0 items-center gap-3">
                                <p className="tabular-nums">
                                    {moneyFormat.format(Number(cost.amount))}
                                </p>

                                {canEditCosts && (
                                    <VehicleCostEditor
                                        key={`${cost.id}-${summary.last_edited_at ?? "none"}`}
                                        shopId={shop.id}
                                        vehicleId={vehicleId}
                                        lastEditedAt={summary.last_edited_at}
                                        cost={cost}
                                    />
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {totalPages > 1 && (
                <nav
                    aria-label="成本分頁"
                    className="mt-6 flex flex-wrap items-center justify-between gap-3"
                >
                    {page > 1 ? (
                        <Link href={pageHref(page - 1)} className={linkClass}>
                            上一頁
                        </Link>
                    ) : (
                        <span />
                    )}

                    <p className="text-sm text-muted-foreground">
                        第 {page}／{totalPages} 頁
                    </p>

                    {page < totalPages ? (
                        <Link href={pageHref(page + 1)} className={linkClass}>
                            下一頁
                        </Link>
                    ) : (
                        <span />
                    )}
                </nav>
            )}
            {canEditCosts && (
                <VehicleCostForm
                    key={`${vehicleId}-${summary.last_edited_at ?? "none"}`}
                    shopId={shop.id}
                    vehicleId={vehicleId}
                    lastEditedAt={summary.last_edited_at}
                    successHref={pageHref(
                        Math.max(1, Math.ceil((total + 1) / pageSize))
                    )}
                />
            )}
        </section>
    );
}