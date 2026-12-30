import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireShopAccess } from "@/lib/shop-access";

export default function SettingsPage() {
    return (
        <Suspense
            fallback={
                <p className="text-sm text-muted-foreground">
                    載入帳號資訊中…
                </p>
            }
        >
            <SettingsHome />
        </Suspense>
    );
}

async function SettingsHome() {
    const { membership, shop } = await requireShopAccess();

    if (membership.role === "owner") {
        redirect("/settings/vehicles");
    }

    return (
        <section className="rounded-xl border bg-card p-6">
            <h2 className="text-lg font-semibold">帳號資訊</h2>
            <p className="mt-4 text-sm">車行：{shop.name}</p>
            <p className="mt-2 text-sm text-muted-foreground">
                目前身分：員工。車行與員工設定由老闆管理。
            </p>
        </section>
    );
}