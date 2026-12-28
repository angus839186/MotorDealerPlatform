import Link from "next/link";
import { Suspense } from "react";
import { canCreateVehicle, getVehiclePageAccess, requireShopAccess } from "@/lib/shop-access";

type SearchParams = { page?: string | string[] };

type VehicleRow = {
  id: string;
  license_plate: string;
  acquired_on: string;
  parking_location: string;
  manufacture_year: number;
  displacement_cc: number | string;
  mileage_km: number | string;
  brand: { name: string } | null;
  model: { name: string } | null;
};

export default function InventoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">庫存管理</h1>
            <p className="mt-2 text-sm text-muted-foreground">查詢與管理車輛資料。</p>
          </div>

          <Suspense fallback={null}>
            <NewInventoryLink />
          </Suspense>
        </div>

        <Suspense fallback={<p className="mt-6 text-muted-foreground">載入庫存中…</p>}>
          <InventoryList searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function NewInventoryLink() {
  if (!(await canCreateVehicle())) return null;

  return (
    <Link href="/inventory/new" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80">
      新增庫存
    </Link>
  );
}

async function InventoryList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { supabase, shop } = await requireShopAccess();

  if (await getVehiclePageAccess("basic") === "none") {
    return (
      <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
        此帳號沒有查看車輛基本資料的權限，請聯絡車行老闆。
      </p>
    );
  }

  const { count, error: countError } = await supabase
    .from("vehicles")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shop.id);

  if (countError) {
    throw new Error("無法讀取庫存數量，請稍後再試。");
  }

  const total = count ?? 0;

  if (total === 0) {
    return (
      <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
        目前尚無庫存資料。
      </p>
    );
  }

  const params = await searchParams;
  const requestedPage = Number(typeof params.page === "string" ? params.page : "1");
  const pageSize = 20;
  const totalPages = Math.ceil(total / pageSize);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, totalPages)
    : 1;
  const from = (page - 1) * pageSize;

  const { data: vehicles, error } = await supabase
    .from("vehicles")
    .select(`
      id,
      license_plate,
      acquired_on,
      parking_location,
      manufacture_year,
      displacement_cc,
      mileage_km,
      brand:vehicle_brands(name),
      model:vehicle_models(name)
    `)
    .eq("shop_id", shop.id)
    .order("acquired_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + pageSize - 1)
    .returns<VehicleRow[]>();

  if (error) {
    throw new Error("無法讀取庫存清單，請稍後再試。");
  }

  const pageLinkClass = "inline-flex min-h-11 items-center rounded-lg border bg-card px-4 text-sm hover:bg-muted";

  return (
    <section className="mt-6">
      <p className="mb-3 text-sm text-muted-foreground">目前共 {total} 筆車輛資料</p>

      <ul className="divide-y rounded-xl border bg-card">
        {(vehicles ?? []).map((vehicle) => (
          <li key={vehicle.id} className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="min-w-0">
              <h2 className="break-words font-semibold">
                {vehicle.brand?.name ?? "品牌資料不可用"}{" "}
                {vehicle.model?.name ?? "車型資料不可用"}
              </h2>
              <p className="mt-2 break-words text-sm text-muted-foreground">
                車牌：{vehicle.license_plate}
              </p>
            </div>

            <div className="text-sm">
              <p>收購日：{vehicle.acquired_on}</p>
              <p className="mt-2 break-words text-muted-foreground">
                停放位置：{vehicle.parking_location}
              </p>
            </div>

            <div className="text-sm text-muted-foreground">
              <p>出廠年份：{vehicle.manufacture_year}</p>
              <p className="mt-2">
                {vehicle.displacement_cc} cc ／ {vehicle.mileage_km} km
              </p>
            </div>
          </li>
        ))}
      </ul>

      <nav aria-label="庫存分頁" className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {page > 1 ? (
          <Link href={`/inventory?page=${page - 1}`} className={pageLinkClass}>上一頁</Link>
        ) : (
          <span aria-disabled="true" className="px-4 text-sm text-muted-foreground">上一頁</span>
        )}

        <p className="text-sm text-muted-foreground">第 {page}／{totalPages} 頁</p>

        {page < totalPages ? (
          <Link href={`/inventory?page=${page + 1}`} className={pageLinkClass}>下一頁</Link>
        ) : (
          <span aria-disabled="true" className="px-4 text-sm text-muted-foreground">下一頁</span>
        )}
      </nav>
    </section>
  );
}