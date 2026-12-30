import "server-only";

import {
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";
import { VehiclePricingForm } from "@/components/vehicle-pricing-form";

type PricingSnapshot = {
  vehicle_id: string;
  expected_price: string | null;
  last_edited_at: string | null;
};

function isPricingSnapshot(
  value: unknown
): value is PricingSnapshot {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return (
    "vehicle_id" in value &&
    typeof value.vehicle_id === "string" &&
    "expected_price" in value &&
    (
      value.expected_price === null ||
      (
        typeof value.expected_price === "string" &&
        /^\d{1,12}(\.\d{1,2})?$/.test(value.expected_price)
      )
    ) &&
    "last_edited_at" in value &&
    (
      value.last_edited_at === null ||
      typeof value.last_edited_at === "string"
    )
  );
}

function formatPrice(value: string) {
  const [whole, fraction = ""] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimal = fraction.replace(/0+$/, "");

  return `NT$ ${grouped}${decimal ? `.${decimal}` : ""}`;
}

export async function VehiclePricingEditor({
  vehicleId,
}: {
  vehicleId: string;
}) {
  const { supabase, shop } = await requireShopAccess();
  const access = await getVehiclePageAccess("pricing");

  if (access === "none") return null;

  const { data, error } = await supabase.rpc(
    "get_vehicle_pricing_snapshot",
    {
      p_shop_id: shop.id,
      p_vehicle_id: vehicleId,
    }
  );

  if (error) {
    throw new Error("無法讀取售價資料，請稍後再試。");
  }

  if (data === null) return null;

  if (
    !isPricingSnapshot(data) ||
    data.vehicle_id.toLowerCase() !== vehicleId.toLowerCase()
  ) {
    throw new Error("售價資料格式不正確，請稍後再試。");
  }

  return (
    <section
      id="pricing-edit"
      aria-labelledby="vehicle-pricing-editor-title"
      className="scroll-mt-6 rounded-xl border bg-card p-6"
    >
      <h2
        id="vehicle-pricing-editor-title"
        className="text-xl font-semibold"
      >
        售價
      </h2>

      <p className="mt-4 text-sm text-muted-foreground">
        目前預計售價
      </p>

      <p className="mt-2 break-words text-2xl font-semibold tabular-nums">
        {data.expected_price === null
          ? "未設定"
          : formatPrice(data.expected_price)}
      </p>

      {access === "edit" && (
        <VehiclePricingForm
          key={`${vehicleId}-${data.last_edited_at ?? "initial"}`}
          shopId={shop.id}
          vehicleId={vehicleId}
          initialPrice={data.expected_price}
          lastEditedAt={data.last_edited_at}
        />
      )}

      <p className="mt-4 text-sm text-muted-foreground">
        此處為預計售價，實際成交價於後續銷售流程另行記錄。
      </p>
    </section>
  );
}