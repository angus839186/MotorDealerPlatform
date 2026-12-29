import { Suspense } from "react";
import { requireShopAccess } from "@/lib/shop-access";
import { BrandSettings } from "@/components/brand-settings";
import {
    REGISTRATION_STATUSES,
    PREPARATION_STATUSES,
} from "@/lib/vehicle-statuses";
import { ShopNameSettings } from "@/components/shop-name-settings";

const optionGroups = [
    {
        category: "registration_status",
        title: "車籍狀態",
        options: REGISTRATION_STATUSES,
    },
    {
        category: "preparation_status",
        title: "整備狀態",
        options: PREPARATION_STATUSES,
    },
] as const;

export default function VehicleSettingsPage() {
    return (
        <main className="flex-1 bg-muted/40 p-4 sm:p-8">
            <div className="mx-auto max-w-6xl">
                <h1 className="text-2xl font-bold">設定</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                    管理車行名稱、品牌與車型，查看系統固定狀態選項。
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

    return (
        <div className="mt-6 space-y-6">
            <ShopNameSettings
                shopId={shop.id}
                initialName={shop.name}
            />
            <BrandSettings
                shopId={shop.id}
                initialBrands={brands ?? []}
                initialModels={models ?? []}
            />

            {optionGroups.map((group) => (
                <section
                    key={group.category}
                    className="rounded-xl border bg-card p-6"
                >
                    <h2 className="text-lg font-semibold">{group.title}</h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        系統固定選項，不提供新增、修改或刪除。
                    </p>

                    <ul className="mt-4 flex flex-wrap gap-2">
                        {group.options.map((option) => (
                            <li
                                key={option}
                                className="rounded-lg bg-muted px-3 py-2 text-sm"
                            >
                                {option}
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    );
}