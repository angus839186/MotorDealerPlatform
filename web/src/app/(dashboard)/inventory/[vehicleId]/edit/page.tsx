import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
    getVehiclePageAccess,
    requireShopAccess,
} from "@/lib/shop-access";
import { EditInventoryForm } from "@/components/edit-inventory-form";
import { VehicleAdditionalDetails } from "@/components/vehicle-additional-details";
import { VehiclePhotoEditor } from "@/components/vehicle-photo-editor";
import { VehiclePricingEditor } from "@/components/vehicle-pricing-editor";
import { VehicleCostsEditor } from "@/components/vehicle-costs-editor";

type Props = {
    params: Promise<{ vehicleId: string }>;
    searchParams: Promise<{
        costPage?: string | string[];
    }>;
};

type VehicleEditRow = {
    id: string;
    brand_id: string;
    model_id: string;
    license_plate: string;
    acquired_on: string;
    last_edited_at: string | null;
};

export default function EditInventoryPage({
    params,
    searchParams,
}: Props) {
    return (
        <main className="flex-1 bg-muted/40 p-4 sm:p-8">
            <div className="mx-auto max-w-4xl">
                <Link
                    href="/inventory"
                    className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
                >
                    ← 返回庫存管理
                </Link>

                <h1 className="mt-4 text-2xl font-bold">編輯車輛</h1>

                <div className="mt-6">
                    <Suspense
                        fallback={
                            <p className="text-muted-foreground">
                                載入車輛資料中…
                            </p>
                        }
                    >
                        <EditInventoryContent
                            params={params}
                            searchParams={searchParams}
                        />
                    </Suspense>
                </div>
            </div>
        </main>
    );
}

async function EditInventoryContent({
    params,
    searchParams,
}: Props) {
    const { supabase, shop } = await requireShopAccess();

    const [
        basicAccess,
        additionalAccess,
        photosAccess,
        pricingAccess,
        costsAccess,
    ] = await Promise.all([
        getVehiclePageAccess("basic"),
        getVehiclePageAccess("additional"),
        getVehiclePageAccess("photos"),
        getVehiclePageAccess("pricing"),
        getVehiclePageAccess("costs"),
    ]);

    const canEditBasic = basicAccess === "edit";
    const canEditAdditional = additionalAccess === "edit";
    const canEditPhotos = photosAccess === "edit";
    const canEditPricing = pricingAccess === "edit";
    const canEditCosts = costsAccess === "edit";

    if (
        basicAccess === "none" ||
        (
            !canEditBasic &&
            !canEditAdditional &&
            !canEditPhotos &&
            !canEditPricing &&
            !canEditCosts
        )
    ) {
        return (
            <p className="rounded-xl border bg-card p-6 text-muted-foreground">
                此帳號沒有編輯車輛資料的權限，請聯絡車行老闆。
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
        .select(
            "id, brand_id, model_id, license_plate, acquired_on, last_edited_at"
        )
        .eq("shop_id", shop.id)
        .eq("id", vehicleId)
        .returns<VehicleEditRow[]>()
        .maybeSingle();

    if (error) {
        throw new Error("無法讀取車輛資料，請稍後再試。");
    }

    if (!vehicle) {
        notFound();
    }

    const [brandsResult, modelsResult] = await Promise.all([
        supabase
            .from("vehicle_brands")
            .select("id, name, is_active")
            .eq("shop_id", shop.id)
            .order("name"),
        supabase
            .from("vehicle_models")
            .select("id, brand_id, name, is_active")
            .eq("shop_id", shop.id)
            .order("name"),
    ]);

    if (brandsResult.error || modelsResult.error) {
        throw new Error("無法讀取品牌與車型，請稍後再試。");
    }

    const allBrands = brandsResult.data ?? [];

    // 保留目前使用的舊選項，避免停用後無法編輯車牌或日期。
    const brands = allBrands.filter(
        (brand) => brand.is_active || brand.id === vehicle.brand_id
    );

    const models = (modelsResult.data ?? []).filter(
        (model) =>
            (model.id === vehicle.model_id &&
                model.brand_id === vehicle.brand_id) ||
            (model.is_active &&
                allBrands.some(
                    (brand) =>
                        brand.id === model.brand_id && brand.is_active
                ))
    );

    return (
        <div className="space-y-6">
            <h2 className="text-xl font-semibold">概況</h2>

            <p className="text-sm text-muted-foreground">
                各區資料分別儲存。請先儲存目前修改的區塊，再修改其他區塊。
            </p>

            {canEditBasic && (
                <EditInventoryForm
                    shopId={shop.id}
                    vehicle={vehicle}
                    brands={brands}
                    models={models}
                />
            )}

            <div id="additional-edit" className="scroll-mt-6">
                <VehicleAdditionalDetails
                    vehicleId={vehicleId}
                    editVersion={{
                        lastEditedAt: vehicle.last_edited_at,
                    }}
                />
            </div>
            {canEditPhotos && (
                <div id="photos-edit" className="scroll-mt-6">
                    <VehiclePhotoEditor
                        shopId={shop.id}
                        vehicleId={vehicleId}
                    />
                </div>
            )}
            <Suspense
                fallback={
                    <p className="text-sm text-muted-foreground">
                        載入成本中…
                    </p>
                }
            >
                <VehicleCostsEditor
                    vehicleId={vehicleId}
                    searchParams={searchParams}
                />
            </Suspense>

            <Suspense
                fallback={
                    <p className="text-sm text-muted-foreground">
                        載入售價中…
                    </p>
                }
            >
                <VehiclePricingEditor vehicleId={vehicleId} />
            </Suspense>
        </div>
    );
}