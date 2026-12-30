import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
    getVehiclePageAccess,
    requireShopAccess,
} from "@/lib/shop-access";
import { VehiclePricingForm } from "@/components/vehicle-pricing-form";
import { VehicleDetailHeaderLoader } from "@/components/vehicle-detail-header";

type Props = {
    params: Promise<{ vehicleId: string }>;
};

type PricingRow = {
    vehicle_id: string;
    expected_price: string | null;
    last_edited_at: string | null;
};

function isPricingRow(value: unknown): value is PricingRow {
    if (typeof value !== "object" || value === null) return false;

    return (
        "vehicle_id" in value &&
        typeof value.vehicle_id === "string" &&
        "expected_price" in value &&
        (
            value.expected_price === null ||
            typeof value.expected_price === "string"
        ) &&
        "last_edited_at" in value &&
        (
            value.last_edited_at === null ||
            typeof value.last_edited_at === "string"
        )
    );
}

const moneyFormat = new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: "TWD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

const linkClass =
    "inline-flex min-h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted";

export default function VehiclePricingPage({ params }: Props) {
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
                    <VehicleDetailHeaderLoader params={params} />
                </Suspense>

                <Suspense
                    fallback={
                        <p className="mt-6 text-muted-foreground">
                            載入售價中…
                        </p>
                    }
                >
                    <VehiclePricingContent params={params} />
                </Suspense>
            </div>
        </main>
    );
}

async function VehiclePricingContent({ params }: Props) {
    const { supabase, shop } = await requireShopAccess();

    const pricingAccess = await getVehiclePageAccess("pricing");
    const canEditPricing = pricingAccess === "edit";

    if (pricingAccess === "none") {
        return (
            <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
                此帳號沒有查看售價的權限，請聯絡車行老闆。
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
            p_page_key: "pricing",
        }
    );

    if (accessError) {
        throw new Error("無法確認車輛售價存取權限，請稍後再試。");
    }

    if (canView !== true) {
        notFound();
    }

    const { data: pricing, error } = await supabase.rpc(
        "get_vehicle_pricing_snapshot",
        {
            p_shop_id: shop.id,
            p_vehicle_id: vehicleId,
        }
    );

    if (error) {
        throw new Error("無法讀取售價資料，請稍後再試。");
    }

    if (pricing === null) {
        notFound();
    }

    if (!isPricingRow(pricing)) {
        throw new Error("售價資料格式不正確，請稍後再試。");
    }

    if (pricing.vehicle_id.toLowerCase() !== vehicleId.toLowerCase()) {
        notFound();
    }

    const canViewBasic =
        (await getVehiclePageAccess("basic")) !== "none";

    const canViewCosts =
        (await getVehiclePageAccess("costs")) !== "none";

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

                {canViewCosts && (
                    <Link
                        href={`/inventory/${vehicleId}/costs`}
                        className={linkClass}
                    >
                        成本
                    </Link>
                )}

                <span
                    aria-current="page"
                    className="inline-flex min-h-11 items-center rounded-lg bg-blue-50 px-4 text-sm font-medium text-blue-700"
                >
                    售價
                </span>
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">預計售價</h2>

                {canEditPricing && canViewBasic && (
                    <Link
                        href={`/inventory/${vehicleId}/edit#pricing-edit`}
                        className={linkClass}
                    >
                        前往編輯頁
                    </Link>
                )}
            </div>

            <p className="mt-6 break-words text-3xl font-semibold tabular-nums">
                {pricing.expected_price !== null
                    ? moneyFormat.format(Number(pricing.expected_price))
                    : "尚未設定"}
            </p>
            {canEditPricing && (
                <VehiclePricingForm
                    shopId={shop.id}
                    vehicleId={vehicleId}
                    initialPrice={pricing.expected_price}
                    lastEditedAt={pricing.last_edited_at}
                />
            )}

            <p className="mt-4 text-sm text-muted-foreground">
                此金額為庫存預計售價，實際成交價將於銷售流程另行記錄。
            </p>
        </section>
    );
}