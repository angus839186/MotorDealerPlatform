import {
  canCreateVehicle,
  requireShopAccess,
} from "@/lib/shop-access";
import { AppNavigation } from "@/components/app-navigation";

export async function DashboardNavigation() {
  const { membership, shop } = await requireShopAccess();
  const isOwner = membership.role === "owner";
  const showCreateVehicle = await canCreateVehicle();

  return (
    <>
      <div className="mb-4 rounded-lg bg-slate-50 p-3 lg:mb-6">
        <p className="break-words text-sm font-medium text-slate-700">
          {shop.name}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          目前身分：{isOwner ? "老闆" : "員工"}
        </p>
      </div>

      <AppNavigation
        showEmployeeSettings={isOwner}
        showVehicleSettings={isOwner}
        showCreateVehicle={showCreateVehicle}
      />
    </>
  );
}