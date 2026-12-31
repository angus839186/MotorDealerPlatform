import { Suspense } from "react";
import {
  canCreateVehicle,
  requireShopAccess,
  getSalesPageAccess,
} from "@/lib/shop-access";
import { AppNavigation } from "@/components/app-navigation";
import { VehicleNotifications } from "@/components/vehicle-notifications";

export async function DashboardNavigation() {
  const { membership, shop } = await requireShopAccess();
  const isOwner = membership.role === "owner";
  const [showCreateVehicle, salesAccess] = await Promise.all([
    canCreateVehicle(),
    getSalesPageAccess(),
  ]);

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 lg:mb-6">
        <div className="min-w-0">
          <p className="break-words text-sm font-medium text-slate-700">
            {shop.name}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            目前身分：{isOwner ? "老闆" : "員工"}
          </p>
        </div>

        <div className="hidden shrink-0 lg:block">
          <Suspense fallback={null}>
            <VehicleNotifications />
          </Suspense>
        </div>
      </div>

      <AppNavigation
        showEmployeeSettings={isOwner}
        showVehicleSettings={isOwner}
        showCreateVehicle={showCreateVehicle}
        showSales={salesAccess !== "none"}
      />
    </>
  );
}