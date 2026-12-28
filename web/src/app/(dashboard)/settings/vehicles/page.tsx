import { Suspense } from "react";
import { requireShopAccess } from "@/lib/shop-access";
import { BrandSettings } from "@/components/brand-settings";
import { VehicleOptionSettings } from "@/components/vehicle-option-settings";

const optionGroups = [
    { category: "acquisition_source", title: "收購來源" },
    { category: "registration_status", title: "車籍狀態" },
    { category: "preparation_status", title: "整備狀態" },
] as const;

export default function VehicleSettingsPage() {
    return (
        <main className="flex-1 bg-muted/40 p-4 sm:p-8">
            <div className="mx-auto max-w-6xl">
                <h1 className="text-2xl font-bold">車輛選項設定</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                    維護品牌、車型、收購來源、車籍狀態與整備狀態。
                </p>

                <Suspense fallback={<p className="mt-6 text-muted-foreground">載入設定中…</p>}>
                    <VehicleOptions />
                </Suspense>
            </div>
        </main>
    );
}

async function VehicleOptions() {
    const { supabase, membership, shop } = await requireShopAccess();

    if (membership.role !== "owner") {
        return (
            <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
                此功能僅供車行老闆使用。
            </p>
        );
    }

    const { data: brands, error } = await supabase
        .from("vehicle_brands")
        .select("id, name, is_active")
        .eq("shop_id", shop.id)
        .order("name");

    if (error) {
        throw new Error("無法讀取品牌設定，請稍後再試。");
    }

    const { data: models, error: modelsError } = await supabase
        .from("vehicle_models")
        .select("id, brand_id, name, is_active")
        .eq("shop_id", shop.id)
        .order("name");

    if (modelsError) {
        throw new Error("無法讀取車型設定，請稍後再試。");
    }

    const { data: options, error: optionsError } = await supabase
        .from("vehicle_options")
        .select("id, category, name, is_active")
        .eq("shop_id", shop.id)
        .order("name");

    if (optionsError) {
        throw new Error("無法讀取車輛選項，請稍後再試。");
    }

    return (
        <div className="mt-6 space-y-6">
            <BrandSettings
                shopId={shop.id}
                initialBrands={brands ?? []}
                initialModels={models ?? []}
            />

            {optionGroups.map((group) => (
                <VehicleOptionSettings
                    key={group.category}
                    shopId={shop.id}
                    category={group.category}
                    title={group.title}
                    initialOptions={(options ?? []).filter((option) => option.category === group.category)}
                />
            ))}
        </div>
    );
}