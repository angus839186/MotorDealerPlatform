import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
    getVehiclePageAccess,
    requireShopAccess,
} from "@/lib/shop-access";
import {
    getTaipeiToday,
    getStockAgeLabel,
} from "@/lib/vehicle-stock-age";
import { VehiclePhotoGallery } from "@/components/vehicle-photo-gallery";
import { VehicleAdditionalDetails } from "@/components/vehicle-additional-details";
import { VehicleDetailHeader } from "@/components/vehicle-detail-header";

type Props = {
    params: Promise<{ vehicleId: string }>;
    searchParams: Promise<{
        photoPage?: string | string[];
    }>;
};

type VehicleOverviewRow = {
    id: string;
    license_plate: string;
    acquired_on: string;
    brand: { name: string } | null;
    model: { name: string } | null;
};

export default function VehicleDetailPage({
    params,
    searchParams,
}: Props) {
    return (
        <main className="flex-1 bg-muted/40 p-4 sm:p-8">
            <div className="mx-auto max-w-6xl">
                <Link
                    href="/inventory"
                    className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
                >
                    ← 返回庫存管理
                </Link>

                <Suspense
                    fallback={
                        <p className="mt-6 text-muted-foreground">
                            載入車輛資料中…
                        </p>
                    }
                >
                    <VehicleOverview
                        params={params}
                        searchParams={searchParams}
                    />
                </Suspense>
            </div>
        </main>
    );
}

async function VehicleOverview({
    params,
    searchParams,
}: Props) {
    const { supabase, shop } = await requireShopAccess();

    if ((await getVehiclePageAccess("basic")) === "none") {
        return (
            <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
                此帳號沒有查看車輛基本資料的權限，請聯絡車行老闆。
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

    const { data: vehicle, error } = await supabase
        .from("vehicles")
        .select(`
      id,
      license_plate,
      acquired_on,
      brand:vehicle_brands(name),
      model:vehicle_models(name)
    `)
        .eq("shop_id", shop.id)
        .eq("id", vehicleId)
        .returns<VehicleOverviewRow[]>()
        .maybeSingle();

    if (error) {
        throw new Error("無法讀取車輛詳情，請稍後再試。");
    }

    if (!vehicle) {
        notFound();
    }
    const canViewPhotos =
        (await getVehiclePageAccess("photos")) !== "none";
    const canViewPricing =
        (await getVehiclePageAccess("pricing")) !== "none";
    const canViewCosts =
        (await getVehiclePageAccess("costs")) !== "none";
    const canEditBasic =
        (await getVehiclePageAccess("basic")) === "edit";
    const fields = [
        {
            label: "品牌",
            value: vehicle.brand?.name ?? "品牌資料不可用",
        },
        {
            label: "車型",
            value: vehicle.model?.name ?? "車型資料不可用",
        },
        {
            label: "車牌",
            value: vehicle.license_plate,
        },
        {
            label: "收購日期",
            value: vehicle.acquired_on,
        },
        {
            label: "庫齡",
            value: getStockAgeLabel(vehicle.acquired_on, getTaipeiToday()),
        },
    ];

    return (
        <>
            <VehicleDetailHeader vehicle={vehicle} />

            <section className="mt-6 rounded-xl border bg-card p-6">
                <nav
                    aria-label="車輛分頁"
                    className="mb-6 flex gap-2 border-b pb-4"
                >
                    <span
                        aria-current="page"
                        className="inline-flex min-h-11 items-center rounded-lg bg-blue-50 px-4 text-sm font-medium text-blue-700"
                    >
                        概況
                    </span>
                    {canViewCosts && (
                        <Link
                            href={`/inventory/${vehicleId}/costs`}
                            className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted"
                        >
                            成本
                        </Link>
                    )}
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
                    <h2 className="text-lg font-semibold">基本資料</h2>

                    {canEditBasic && (
                        <Link
                            href={`/inventory/${vehicleId}/edit`}
                            className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-medium hover:bg-muted"
                        >
                            編輯基本資料
                        </Link>
                    )}
                </div>

                <dl className="mt-6 grid gap-6 sm:grid-cols-2">
                    {fields.map((field) => (
                        <div key={field.label} className="border-b pb-4">
                            <dt className="text-sm text-muted-foreground">
                                {field.label}
                            </dt>
                            <dd className="mt-2 break-words font-medium">
                                {field.value}
                            </dd>
                        </div>
                    ))}
                </dl>
                <Suspense
                    fallback={
                        <p className="mt-6 text-sm text-muted-foreground">
                            載入選填資料中…
                        </p>
                    }
                >
                    <VehicleAdditionalDetails vehicleId={vehicleId} />
                </Suspense>
                {canViewPhotos && (
                    <Suspense
                        fallback={
                            <p className="mt-6 text-sm text-muted-foreground">
                                載入照片中…
                            </p>
                        }
                    >
                        <VehiclePhotoGallery
                            vehicleId={vehicleId}
                            searchParams={searchParams}
                        />
                    </Suspense>
                )}
            </section>
        </>
    );
}