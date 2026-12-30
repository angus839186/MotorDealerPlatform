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
    <header className="mt-6 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] md:items-center">
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">
          車牌
        </p>
        <h1 className="mt-1 break-words text-3xl font-bold tracking-tight sm:text-4xl">
          {vehicle.license_plate}
        </h1>
      </div>

      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">
          品牌／車型
        </p>
        <p className="mt-1 break-words text-lg font-semibold">
          {vehicle.brand?.name ?? "品牌資料不可用"}{" "}
          {vehicle.model?.name ?? "車型資料不可用"}
        </p>
      </div>

      <div>
        <p className="text-sm text-muted-foreground">
          收購日期
        </p>
        <p className="mt-1 font-medium tabular-nums">
          {vehicle.acquired_on}
        </p>
      </div>

      <Suspense fallback={null}>
        <VehicleListingControl vehicleId={vehicle.id} />
      </Suspense>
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