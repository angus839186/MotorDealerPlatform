import "server-only";

import { notFound } from "next/navigation";
import {
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";
import { Suspense } from "react";
import { VehicleListingControl } from "@/components/vehicle-listing-control";

type VehicleHeaderRow = {
  id: string;
  license_plate: string;
  acquired_on: string;
  brand: { name: string } | null;
  model: { name: string } | null;
};

export function VehicleDetailHeader({
  vehicle,
}: {
  vehicle: VehicleHeaderRow;
}) {
  return (
    <header className="mt-6 rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground">
            車牌
          </p>

          <h1 className="mt-1 break-words text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {vehicle.license_plate}
          </h1>

          <p className="mt-2 break-words text-base font-medium text-slate-600">
            {vehicle.brand?.name ?? "品牌資料不可用"}{" "}
            {vehicle.model?.name ?? "車型資料不可用"}
          </p>

          <dl className="mt-4 inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <dt className="text-muted-foreground">
              收購日期
            </dt>
            <dd className="font-medium tabular-nums">
              {vehicle.acquired_on}
            </dd>
          </dl>
        </div>

        <Suspense fallback={null}>
          <VehicleListingControl vehicleId={vehicle.id} />
        </Suspense>
      </div>
    </header>
  );
}

export async function VehicleDetailHeaderLoader({
  params,
}: {
  params: Promise<{ vehicleId: string }>;
}) {
  const { supabase, shop } = await requireShopAccess();

  if ((await getVehiclePageAccess("basic")) === "none") {
    return (
      <h1 className="mt-4 text-2xl font-bold">
        車輛詳情
      </h1>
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
    .from("vehicle_inventory")
    .select("id, license_plate, acquired_on, brand, model")
    .eq("shop_id", shop.id)
    .eq("id", vehicleId)
    .returns<VehicleHeaderRow[]>()
    .maybeSingle();

  if (error) {
    throw new Error("無法讀取車輛標題，請稍後再試。");
  }

  if (!vehicle) notFound();

  return <VehicleDetailHeader vehicle={vehicle} />;
}