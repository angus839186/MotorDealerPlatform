import "server-only";

import {
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";
import Link from "next/link";
import { VehicleAdditionalForm } from "@/components/vehicle-additional-form";

const additionalFields = [
  {
    key: "manufacture_year",
    label: "出廠年份",
    unit: "",
  },
  {
    key: "displacement_cc",
    label: "排氣量",
    unit: " cc",
  },
  {
    key: "mileage_km",
    label: "里程",
    unit: " km",
  },
  {
    key: "parking_location",
    label: "停放位置",
    unit: "",
  },
  {
    key: "registration_status",
    label: "車籍狀態",
    unit: "",
  },
  {
    key: "insurance_due_on",
    label: "強制險期限",
    unit: "",
  },
  {
    key: "reinstatement_due_on",
    label: "復駛期限",
    unit: "",
  },
  {
    key: "emissions_due_on",
    label: "排氣檢驗期限",
    unit: "",
  },
  {
    key: "condition_description",
    label: "車況及故障描述",
    unit: "",
  },
] as const;

type AdditionalDetails = Record<
  (typeof additionalFields)[number]["key"],
  string | null
>;

function isAdditionalDetails(
  value: unknown
): value is AdditionalDetails {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return additionalFields.every(({ key }) => {
    if (!(key in value)) return false;

    const fieldValue: unknown = Reflect.get(value, key);

    return fieldValue === null || typeof fieldValue === "string";
  });
}

export async function VehicleAdditionalDetails({
  vehicleId,
  editVersion,
}: {
  vehicleId: string;
  editVersion?: {
    lastEditedAt: string | null;
  };
}) {
  const { supabase, shop } = await requireShopAccess();

  const access = await getVehiclePageAccess("additional");

  if (access === "none") return null;

  const { data, error } = await supabase.rpc(
    "get_vehicle_additional_details",
    {
      p_shop_id: shop.id,
      p_vehicle_id: vehicleId,
    }
  );

  if (error) {
    throw new Error("無法讀取車輛選填資料，請稍後再試。");
  }

  if (data === null) return null;

  if (!isAdditionalDetails(data)) {
    throw new Error("車輛選填資料格式不正確，請稍後再試。");
  }
  if (editVersion !== undefined && access === "edit") {
    return (
      <VehicleAdditionalForm
        shopId={shop.id}
        vehicleId={vehicleId}
        details={data}
        lastEditedAt={editVersion.lastEditedAt}
      />
    );
  }

  return (
    <section
      aria-labelledby="vehicle-additional-title"
      className="mt-8 border-t pt-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="vehicle-additional-title"
          className="text-lg font-semibold"
        >
          選填資料
        </h2>

        {access === "edit" && editVersion === undefined && (
          <Link
            href={`/inventory/${vehicleId}/edit#additional-edit`}
            className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted"
          >
            編輯選填資料
          </Link>
        )}
      </div>

      <dl className="mt-6 grid gap-6 sm:grid-cols-2">
        {additionalFields.map((field) => {
          const value = data[field.key];
          const isDescription =
            field.key === "condition_description";

          return (
            <div
              key={field.key}
              className={`border-b pb-4 ${isDescription ? "sm:col-span-2" : ""
                }`}
            >
              <dt className="text-sm text-muted-foreground">
                {field.label}
              </dt>

              <dd className="mt-2 whitespace-pre-wrap break-words font-medium">
                {value === null || value === ""
                  ? "未填寫"
                  : `${value}${field.unit}`}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}