import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { canCreateVehicle, requireShopAccess, getVehiclePageAccess } from "@/lib/shop-access";
import { NewInventoryForm } from "@/components/new-inventory-form";

export default function NewInventoryPage() {
  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/inventory" className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground">
          ← 返回庫存管理
        </Link>

        <h1 className="mt-4 text-2xl font-bold">新增庫存</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          建立車輛基本資料。
        </p>

        <div className="mt-6">
          <Suspense fallback={<p className="text-muted-foreground">載入建檔資料中…</p>}>
            <NewInventoryContent />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function NewInventoryContent() {
  const { supabase, user, shop, membership } = await requireShopAccess();

  if (!(await canCreateVehicle())) {
    return (
      <p className="rounded-xl border bg-card p-6 text-muted-foreground">
        此帳號尚未被授權新增車輛，請聯絡車行老闆。
      </p>
    );
  }

  const [brandsResult, modelsResult] = await Promise.all([
    supabase.from("vehicle_brands")
      .select("id, name").eq("shop_id", shop.id).eq("is_active", true).order("name"),
    supabase.from("vehicle_models")
      .select("id, brand_id, name").eq("shop_id", shop.id).eq("is_active", true).order("name"),
  ]);

  if (brandsResult.error || modelsResult.error) {
    throw new Error("無法讀取品牌與車型，請稍後再試。");
  }

  const brands = brandsResult.data ?? [];
  const models = (modelsResult.data ?? []).filter(
    (model) => brands.some((brand) => brand.id === model.brand_id)
  );

  if (!brands.length || !models.length) {

    return (
      <section className="rounded-xl border bg-card p-6">
        <p className="text-muted-foreground">請先由老闆建立啟用的品牌與車型。</p>
        {membership.role === "owner" && (
          <Link href="/settings/vehicles" className="mt-4 inline-flex min-h-11 items-center underline">
            前往車輛選項設定
          </Link>
        )}
      </section>
    );
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  const initialDate = `${part("year")}-${part("month")}-${part("day")}`;
  const canUploadPhotos = (await getVehiclePageAccess("photos")) === "edit";
  const canEditCosts =
    (await getVehiclePageAccess("costs")) === "edit";

  const canEditPricing =
    (await getVehiclePageAccess("pricing")) === "edit";
  return (
    <NewInventoryForm
      shopId={shop.id}
      userId={user.id}
      vehicleId={randomUUID()}
      initialDate={initialDate}
      brands={brands}
      models={models}
      canUploadPhotos={canUploadPhotos}
      canEditCosts={canEditCosts}
      canEditPricing={canEditPricing}
    />
  );
}