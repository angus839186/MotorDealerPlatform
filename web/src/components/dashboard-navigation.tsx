import { requireShopAccess } from "@/lib/shop-access";
import { AppNavigation } from "@/components/app-navigation";

export async function DashboardNavigation() {
  const { membership, shop } = await requireShopAccess();
  const isOwner = membership.role === "owner";

  return (
    <>
      <div className="mb-4 rounded-lg bg-muted/50 p-3">
        <p className="break-words text-sm font-medium">{shop.name}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          目前身分：{isOwner ? "老闆" : "員工"}
        </p>
      </div>

      <AppNavigation showEmployeeSettings={isOwner} showVehicleSettings={isOwner} />
    </>
  );
}