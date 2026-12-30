"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { VehiclePhotoUpload } from "@/components/vehicle-photo-upload";
import { REGISTRATION_STATUSES } from "@/lib/vehicle-statuses";
import { Plus, Trash2 } from "lucide-react";

type Props = {
  shopId: string;
  userId: string;
  vehicleId: string;
  initialDate: string;
  brands: { id: string; name: string }[];
  models: { id: string; brand_id: string; name: string }[];
  canUploadPhotos: boolean;
  canEditCosts: boolean;
  canEditPricing: boolean;
};
type CostRow = {
  id: string;
  title: string;
  amount: string;
};

function isValidMoney(value: string) {
  return (
    /^\d{1,12}(\.\d{1,2})?$/.test(value) &&
    Number(value) < 1000000000000
  );
}

type Field = {
  name: string;
  label: string;
  type: "text" | "date" | "number";
  min?: number;
  max?: number;
  step?: string;
  defaultValue?: string;
  required?: boolean;
};

export function NewInventoryForm({
  shopId,
  userId,
  vehicleId,
  initialDate,
  brands,
  models,
  canUploadPhotos,
  canEditCosts,
  canEditPricing,
}: Props) {
  const [brandId, setBrandId] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [message, setMessage] = useState("");
  const [hasPendingPhotos, setHasPendingPhotos] = useState(false);
  const [costRows, setCostRows] = useState<CostRow[]>([]);
  const [expectedPrice, setExpectedPrice] = useState("");

  const availableModels = models.filter((model) => model.brand_id === brandId);
  const statusFields = [
    {
      name: "registration_status",
      label: "車籍狀態",
      options: REGISTRATION_STATUSES,
      defaultValue: "一般",
    },
  ] as const;
  const fields: Field[] = [
    {
      name: "license_plate",
      label: "車牌",
      type: "text",
      required: true,
    },
    {
      name: "acquired_on",
      label: "收購日期",
      type: "date",
      defaultValue: initialDate,
      required: true,
    },
    {
      name: "manufacture_year",
      label: "出廠年份",
      type: "number",
      min: 1,
      max: 9999,
      step: "1"
    },
    {
      name: "displacement_cc",
      label: "排氣量（cc）",
      type: "number",
      min: 0,
      step: "any"
    },
    {
      name: "mileage_km",
      label: "里程（km）",
      type: "number",
      min: 0,
      step: "any"
    },
    {
      name: "parking_location",
      label: "停放位置",
      type: "text"
    },
    {
      name: "insurance_due_on",
      label: "強制險期限",
      type: "date",
    },
    {
      name: "reinstatement_due_on",
      label: "復駛期限",
      type: "date",
    },
    {
      name: "emissions_due_on",
      label: "排氣檢驗期限",
      type: "date",
    },
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || isSaved) return;

    const formData = new FormData(event.currentTarget);
    const text = (name: string) => String(formData.get(name) ?? "").trim();
    const modelId = text("model_id");
    const registrationStatus = text("registration_status");

    if (
      registrationStatus &&
      !REGISTRATION_STATUSES.some((status) => status === registrationStatus)
    ) {
      setMessage("請選擇有效的車籍狀態。");
      return;
    }

    if (!brands.some((brand) => brand.id === brandId)
      || !models.some((model) => model.id === modelId && model.brand_id === brandId)) {
      setMessage("請選擇有效的品牌與車型。");
      return;
    }

    if (fields.some((field) => field.required && !text(field.name))) {
      setMessage("請填寫車牌與收購日期。");
      return;
    }

    const optionalNumber = (name: string): number | null => {
      const value = text(name);
      return value === "" ? null : Number(value);
    };

    const year = optionalNumber("manufacture_year");
    const displacement = optionalNumber("displacement_cc");
    const mileage = optionalNumber("mileage_km");

    if (
      year !== null &&
      (!Number.isInteger(year) || year < 1 || year > 9999)
    ) {
      setMessage("出廠年份必須為 1 至 9999 的整數，或留空。");
      return;
    }

    if (
      ![displacement, mileage].every(
        (value) => value === null || (Number.isFinite(value) && value >= 0)
      )
    ) {
      setMessage("排氣量與里程必須是非負數，或留空。");
      return;
    }
    if (!canEditCosts && costRows.length > 0) {
      setMessage("目前沒有成本編輯權限。");
      return;
    }

    if (!canEditPricing && expectedPrice.trim() !== "") {
      setMessage("目前沒有售價編輯權限。");
      return;
    }

    for (const row of costRows) {
      const title = row.title.trim();
      const amount = row.amount.trim();

      if (!title || Array.from(title).length > 100) {
        setMessage("每筆成本都需要填寫 1～100 字的名稱。");
        return;
      }

      if (!isValidMoney(amount)) {
        setMessage("成本金額須為非負數，最多兩位小數，且小於一兆。");
        return;
      }
    }

    const priceText = expectedPrice.trim();

    if (priceText !== "" && !isValidMoney(priceText)) {
      setMessage("預計售價須為非負數，最多兩位小數，且小於一兆。");
      return;
    }

    const costs = costRows.map((row) => ({
      title: row.title.trim(),
      amount: Number(row.amount.trim()),
    }));

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data: savedVehicleId, error } = await supabase.rpc(
        "create_vehicle_with_finance",
        {
          p_shop_id: shopId,
          p_vehicle_id: vehicleId,
          p_vehicle: {
            brand_id: brandId,
            model_id: modelId,
            license_plate: text("license_plate"),
            acquired_on: text("acquired_on"),
            parking_location: text("parking_location") || null,
            condition_description: text("condition_description") || null,
            manufacture_year: year,
            displacement_cc: displacement,
            mileage_km: mileage,
            insurance_due_on: text("insurance_due_on") || null,
            reinstatement_due_on: text("reinstatement_due_on") || null,
            emissions_due_on: text("emissions_due_on") || null,
            registration_status: registrationStatus || null,
          },
          p_costs: costs,
          p_expected_price: priceText === "" ? null : priceText,
        }
      );

      if (error || savedVehicleId !== vehicleId) {
        setMessage(
          error?.code === "23505"
            ? "此筆建檔可能已完成，請先確認庫存或請老闆協助確認。"
            : error?.code === "42501"
              ? "無法儲存，請確認新增、成本及售價權限，並確認品牌與車型仍可使用。"
              : ["22023", "22P02", "22003", "22007", "22008", "23502", "23514"]
                .includes(error?.code ?? "")
                ? "資料格式不正確，請檢查必填欄位、日期與金額。"
                : "無法確認儲存結果，請先確認庫存或請老闆協助確認。"
        );
        return;
      }

      setIsSaved(true);
      setMessage("車輛已新增，已填寫的成本與預計售價也已儲存。");
    } catch {
      setMessage("無法確認儲存結果，請先確認庫存或請老闆協助確認。");
    } finally {
      setIsSaving(false);
    }
  }

  const inputClass = "min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 text-base";

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border bg-card p-6">
      <section aria-labelledby="vehicle-overview-title">
        <h2
          id="vehicle-overview-title"
          className="text-xl font-semibold"
        >
          概況
        </h2>

        <h3 className="mt-6 text-lg font-semibold">
          基本資料
        </h3>
        <p className="mt-2 text-sm text-muted-foreground">以下欄位皆為必填。</p>

        <fieldset disabled={isSaving || isSaved} className="mt-6 grid gap-5 sm:grid-cols-2">
          <legend className="sr-only">車輛基本資料</legend>

          <div className="space-y-2">
            <label htmlFor="brand_id" className="text-sm font-medium">品牌 *</label>
            <select
              id="brand_id"
              value={brandId}
              onChange={(event) => setBrandId(event.target.value)}
              required
              className={inputClass}
            >
              <option value="">請選擇品牌</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>{brand.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="model_id" className="text-sm font-medium">車型 *</label>
            <select
              key={brandId}
              id="model_id"
              name="model_id"
              defaultValue=""
              required
              disabled={!brandId || availableModels.length === 0}
              className={inputClass}
            >
              <option value="">請選擇車型</option>
              {availableModels.map((model) => (
                <option key={model.id} value={model.id}>{model.name}</option>
              ))}
            </select>
            {brandId && availableModels.length === 0 && (
              <p className="text-sm text-muted-foreground">此品牌尚無啟用車型，請由老闆先設定。</p>
            )}
          </div>

          {fields.filter((field) => field.required).map((field) => (
            <div key={field.name} className="space-y-2">
              <label htmlFor={field.name} className="text-sm font-medium">{field.label} *</label>
              <input
                id={field.name}
                name={field.name}
                type={field.type}
                min={field.min}
                max={field.max}
                step={field.step}
                defaultValue={field.defaultValue}
                required
                className={inputClass}
              />
            </div>
          ))}

        </fieldset>
        {canUploadPhotos && (
          <VehiclePhotoUpload
            shopId={shopId}
            vehicleId={vehicleId}
            vehicleSaved={isSaved}
            disabled={isSaving}
            onPendingChange={setHasPendingPhotos}
          />
        )}
        <div className="mt-8 border-t pt-6">
          <h3 className="text-lg font-semibold">選填資料</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            以下欄位可留空，之後再補充。
          </p>

          <fieldset
            disabled={isSaving || isSaved}
            className="mt-6 grid gap-5 sm:grid-cols-2"
          >
            <legend className="sr-only">車輛選填資料</legend>
            {statusFields.map((field) => (
              <div key={field.name} className="space-y-2">
                <label htmlFor={field.name} className="text-sm font-medium">
                  {field.label}
                </label>

                <select
                  id={field.name}
                  name={field.name}
                  defaultValue={field.defaultValue}
                  className={inputClass}
                >
                  <option value="">未設定</option>
                  {field.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            ))}

            {fields.filter((field) => !field.required).map((field) => (
              <div key={field.name} className="space-y-2">
                <label htmlFor={field.name} className="text-sm font-medium">
                  {field.label}
                </label>
                <input
                  id={field.name}
                  name={field.name}
                  type={field.type}
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  defaultValue={field.defaultValue}
                  className={inputClass}
                />
              </div>
            ))}

            <div className="space-y-2 sm:col-span-2">
              <label
                htmlFor="condition_description"
                className="text-sm font-medium"
              >
                車況及故障描述
              </label>
              <textarea
                id="condition_description"
                name="condition_description"
                rows={4}
                className="w-full rounded-lg border bg-background p-3 text-base"
              />
            </div>
          </fieldset>
        </div>
      </section>

      {canEditCosts && (
        <fieldset
          disabled={isSaving || isSaved}
          aria-labelledby="vehicle-costs-title"
          className="mt-8 min-w-0 space-y-4 border-t pt-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="vehicle-costs-title"
              className="text-xl font-semibold"
            >
              成本
            </h2>

            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setCostRows((current) => [
                  ...current,
                  {
                    id: crypto.randomUUID(),
                    title: "",
                    amount: "",
                  },
                ]);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              新增成本
            </Button>
          </div>

          {costRows.length === 0 && (
            <p className="text-sm text-muted-foreground">
              尚未填寫成本，可留空。
            </p>
          )}

          {costRows.map((row, index) => (
            <div
              key={row.id}
              className="grid gap-3 rounded-lg border p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
            >
              <div className="space-y-2">
                <label
                  htmlFor={`cost-title-${row.id}`}
                  className="text-sm font-medium"
                >
                  成本名稱 {index + 1}
                </label>

                <input
                  id={`cost-title-${row.id}`}
                  value={row.title}
                  required
                  maxLength={100}
                  placeholder="例如：收購費、維修費"
                  className={inputClass}
                  onChange={(event) => {
                    const value = event.target.value;

                    setCostRows((current) =>
                      current.map((item) =>
                        item.id === row.id
                          ? { ...item, title: value }
                          : item
                      )
                    );
                  }}
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor={`cost-amount-${row.id}`}
                  className="text-sm font-medium"
                >
                  金額（元）
                </label>

                <input
                  id={`cost-amount-${row.id}`}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="999999999999.99"
                  step="0.01"
                  value={row.amount}
                  required
                  className={inputClass}
                  onChange={(event) => {
                    const value = event.target.value;

                    setCostRows((current) =>
                      current.map((item) =>
                        item.id === row.id
                          ? { ...item, amount: value }
                          : item
                      )
                    );
                  }}
                />
              </div>

              <Button
                type="button"
                variant="outline"
                aria-label={`移除第 ${index + 1} 筆成本`}
                title="移除成本"
                className="min-h-11 min-w-11 self-end text-destructive"
                onClick={() => {
                  setCostRows((current) =>
                    current.filter((item) => item.id !== row.id)
                  );
                }}
              >
                <Trash2 aria-hidden="true" className="size-5" />
              </Button>
            </div>
          ))}
        </fieldset>
      )}

      {canEditPricing && (
        <fieldset
          disabled={isSaving || isSaved}
          aria-labelledby="vehicle-pricing-title"
          className="mt-8 min-w-0 space-y-3 border-t pt-6"
        >
          <h2
            id="vehicle-pricing-title"
            className="text-xl font-semibold"
          >
            售價
          </h2>

          <div className="space-y-2">
            <label
              htmlFor="expected_price"
              className="text-sm font-medium"
            >
              預計售價（元）
            </label>

            <input
              id="expected_price"
              type="number"
              inputMode="decimal"
              min="0"
              max="999999999999.99"
              step="0.01"
              value={expectedPrice}
              onChange={(event) =>
                setExpectedPrice(event.target.value)
              }
              className={inputClass}
            />
          </div>

          <p className="text-sm text-muted-foreground">
            可留空；實際成交價將於後續銷售流程另行填寫。
          </p>
        </fieldset>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={
            isSaving ||
            isSaved ||
            !brandId ||
            availableModels.length === 0
          }
          className="min-h-11"
        >
          {isSaving
            ? "儲存中…"
            : isSaved
              ? "已新增"
              : "新增車輛"}
        </Button>

        {isSaved && (
          <Button
            type="button"
            variant="outline"
            disabled={hasPendingPhotos}
            onClick={() => window.location.reload()}
            className="min-h-11"
          >
            新增下一台
          </Button>
        )}
      </div>

      <p
        role="status"
        className="mt-4 text-sm text-muted-foreground"
      >
        {message}
      </p>
    </form>
  );
}