import "server-only";

import {
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";
import { VehicleNotificationsDialog } from "@/components/vehicle-notifications-dialog";

export async function VehicleNotifications() {
  const { shop } = await requireShopAccess();

  const [basicAccess, additionalAccess] = await Promise.all([
    getVehiclePageAccess("basic"),
    getVehiclePageAccess("additional"),
  ]);

  if (
    basicAccess === "none" ||
    additionalAccess === "none"
  ) {
    return null;
  }

  return <VehicleNotificationsDialog shopId={shop.id} />;
}