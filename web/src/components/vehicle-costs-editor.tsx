import "server-only";

import Link from "next/link";
import {
  getVehiclePageAccess,
  requireShopAccess,
} from "@/lib/shop-access";
import { VehicleCostForm } from "@/components/vehicle-cost-form";
import { VehicleCostEditor } from "@/components/vehicle-cost-editor";

type Props = {
  vehicleId: string;
  searchParams: Promise<{
    costPage?: string | string[];
  }>;
};

type CostRow = {
  id: string;
  title: string;
  amount: number | string;
};

type CostSummary = {
  vehicle_id: string;
  cost_count: string;
  total_amount: string;
  last_edited_at: string | null;
};

function isCostSummary(value: unknown): value is CostSummary {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return (
    "vehicle_id" in value &&
    typeof value.vehicle_id === "string" &&
    "cost_count" in value &&
    typeof value.cost_count === "string" &&
    /^\d+$/.test(value.cost_count) &&
    Number.isSafeInteger(Number(value.cost_count)) &&
    "total_amount" in value &&
    typeof value.total_amount === "string" &&
    /^\d+(\.\d{1,2})?$/.test(value.total_amount) &&
    "last_edited_at" in value &&
    (
      value.last_edited_at === null ||
      typeof value.last_edited_at === "string"
    )
  );
}

function formatMoney(value: string | number) {
  const [whole, fraction = ""] = String(value).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimal = fraction.replace(/0+$/, "");

  return `NT$ ${grouped}${decimal ? `.${decimal}` : ""}`;
}

export async function VehicleCostsEditor({
  vehicleId,
  searchParams,
}: Props) {
  const { supabase, shop } = await requireShopAccess();
  const access = await getVehiclePageAccess("costs");

  if (access === "none") return null;

  const { data: summary, error: summaryError } =
    await supabase.rpc("get_vehicle_cost_summary", {
      p_shop_id: shop.id,
      p_vehicle_id: vehicleId,
    });

  if (summaryError) {
    throw new Error("無法讀取成本摘要，請稍後再試。");
  }

  if (summary === null) return null;

  if (
    !isCostSummary(summary) ||
    summary.vehicle_id.toLowerCase() !== vehicleId.toLowerCase()
  ) {
    throw new Error("成本摘要格式不正確，請稍後再試。");
  }

  const query = await searchParams;
  const requestedPage = Number(
    typeof query.costPage === "string" ? query.costPage : "1"
  );

  const pageSize = 20;
  const total = Number(summary.cost_count);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, totalPages)
      : 1;

  const from = (page - 1) * pageSize;

  const { data: costs, error } = await supabase
    .from("vehicle_costs")
    .select("id, title, amount")
    .eq("shop_id", shop.id)
    .eq("vehicle_id", vehicleId)
    .order("created_at")
    .order("id")
    .range(from, from + pageSize - 1)
    .returns<CostRow[]>();

  if (error) {
    throw new Error("無法讀取成本明細，請稍後再試。");
  }

  const pageHref = (targetPage: number) =>
    `/inventory/${vehicleId}/edit?costPage=${targetPage}#costs-edit`;

  const linkClass =
    "inline-flex min-h-11 items-center rounded-lg border px-4 text-sm hover:bg-muted";

  return (
    <section
      id="costs-edit"
      aria-labelledby="vehicle-costs-editor-title"
      className="scroll-mt-6 rounded-xl border bg-card p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="vehicle-costs-editor-title"
          className="text-xl font-semibold"
        >
          成本
        </h2>

        <p className="text-sm text-muted-foreground">
          共 {total} 筆
        </p>
      </div>

      <dl className="mt-5 rounded-lg bg-muted/50 p-4">
        <dt className="text-sm text-muted-foreground">
          已登錄成本合計
        </dt>
        <dd className="mt-2 break-words text-2xl font-semibold tabular-nums">
          {formatMoney(summary.total_amount)}
        </dd>
      </dl>

      {total === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">
          尚未填寫成本。
        </p>
      ) : (
        <ul className="mt-6 divide-y rounded-lg border">
          {(costs ?? []).map((cost) => (
            <li
              key={cost.id}
              className="flex flex-wrap items-start justify-between gap-3 p-4"
            >
              <p className="min-w-0 flex-1 break-words font-medium">
                {cost.title}
              </p>

              <div className="flex shrink-0 items-center gap-3">
                <p className="tabular-nums">
                  {formatMoney(cost.amount)}
                </p>

                {access === "edit" && (
                  <VehicleCostEditor
                    key={`${cost.id}-${summary.last_edited_at ?? "initial"}`}
                    shopId={shop.id}
                    vehicleId={vehicleId}
                    lastEditedAt={summary.last_edited_at}
                    cost={cost}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav
          aria-label="編輯頁成本分頁"
          className="mt-6 flex flex-wrap items-center justify-between gap-3"
        >
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className={linkClass}>
              上一頁
            </Link>
          ) : (
            <span />
          )}

          <p className="text-sm text-muted-foreground">
            第 {page}／{totalPages} 頁
          </p>

          {page < totalPages ? (
            <Link href={pageHref(page + 1)} className={linkClass}>
              下一頁
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}

      {access === "edit" && (
        <VehicleCostForm
          key={`${vehicleId}-${summary.last_edited_at ?? "initial"}`}
          shopId={shop.id}
          vehicleId={vehicleId}
          lastEditedAt={summary.last_edited_at}
          successHref={pageHref(
            Math.max(1, Math.ceil((total + 1) / pageSize))
          )}
        />
      )}
    </section>
  );
}