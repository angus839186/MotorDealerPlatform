import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
    getVehiclePageAccess,
    requireShopAccess,
} from "@/lib/shop-access";

type Props = {
    params: Promise<{ vehicleId: string }>;
    searchParams: Promise<{ page?: string | string[] }>;
};

type CostRow = {
    id: string;
    title: string;
    amount: number | string;
};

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

                <h1 className="mt-4 text-2xl font-bold">車輛詳情</h1>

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

    if ((await getVehiclePageAccess("costs")) === "none") {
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

    const { data: canView, error: accessError } = await supabase.rpc(
        "can_view_vehicle_finance",
        {
            p_shop_id: shop.id,
            p_vehicle_id: vehicleId,
            p_page_key: "costs",
        }
    );

    if (accessError) {
        throw new Error("無法確認車輛成本存取權限，請稍後再試。");
    }

    if (canView !== true) {
        notFound();
    }

    const { count, error: countError } = await supabase
        .from("vehicle_costs")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", shop.id)
        .eq("vehicle_id", vehicleId);

    if (countError) {
        throw new Error("無法讀取成本筆數，請稍後再試。");
    }

    const query = await searchParams;
    const requestedPage = Number(
        typeof query.page === "string" ? query.page : "1"
    );

    const pageSize = 20;
    const total = count ?? 0;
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
    const canViewPhotos =
        (await getVehiclePageAccess("photos")) !== "none";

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
                {canViewPhotos && (
                    <Link
                        href={`/inventory/${vehicleId}/photos`}
                        className={linkClass}
                    >
                        照片
                    </Link>
                )}
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">成本明細</h2>
                <p className="text-sm text-muted-foreground">
                    共 {total} 筆成本
                </p>
            </div>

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
                            <p className="shrink-0 tabular-nums">
                                {moneyFormat.format(Number(cost.amount))}
                            </p>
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
        </section>
    );
}