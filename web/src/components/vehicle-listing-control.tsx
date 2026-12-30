import "server-only";

import { requireShopAccess } from "@/lib/shop-access";
import { VehicleListingToggle } from "@/components/vehicle-listing-toggle";

type ListingRow = {
  id: string;
  is_listed: boolean;
  last_edited_at: string | null;
};

export async function VehicleListingControl({
  vehicleId,
}: {
  vehicleId: string;
}) {
  const { supabase, shop, membership } = await requireShopAccess();

  if (membership.role !== "owner") return null;

  const { data: vehicle, error } = await supabase
    .from("vehicles")
    .select("id, is_listed, last_edited_at")
    .eq("shop_id", shop.id)
    .eq("id", vehicleId)
    .returns<ListingRow[]>()
    .maybeSingle();

  if (error) {
    throw new Error("無法讀取上架狀態，請稍後再試。");
  }

  if (!vehicle) return null;

  return (
    <VehicleListingToggle
      shopId={shop.id}
      vehicleId={vehicle.id}
      initialIsListed={vehicle.is_listed}
      lastEditedAt={vehicle.last_edited_at}
    />
  );
}