"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { REGISTRATION_STATUSES } from "@/lib/vehicle-statuses";

const inputFields = [
  { name: "manufacture_year", label: "出廠年份", type: "number" },
  { name: "displacement_cc", label: "排氣量（cc）", type: "number" },
  { name: "mileage_km", label: "里程（km）", type: "number" },
  { name: "parking_location", label: "停放位置", type: "text" },
  { name: "insurance_due_on", label: "強制險期限", type: "date" },
  { name: "reinstatement_due_on", label: "復駛期限", type: "date" },
  { name: "emissions_due_on", label: "排氣檢驗期限", type: "date" },
] as const;

type AdditionalData = Record<
  | (typeof inputFields)[number]["name"]
  | "registration_status"
  | "condition_description",
  string | null
>;

type Props = {
  shopId: string;
  vehicleId: string;
  details: AdditionalData;
  lastEditedAt: string | null;
};

export function VehicleAdditionalForm({
  shopId,
  vehicleId,
  details,
  lastEditedAt,
}: Props) {
  const [isSaving, setIsSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");

  const inputClass =
    "min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 text-base";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || needsReload) return;

    const formData = new FormData(event.currentTarget);

    function optional(name: string) {
      const value = String(formData.get(name) ?? "").trim();
      return value === "" ? null : value;
    }

    const payload: AdditionalData = {
      manufacture_year: optional("manufacture_year"),
      displacement_cc: optional("displacement_cc"),
      mileage_km: optional("mileage_km"),
      parking_location: optional("parking_location"),
      registration_status: optional("registration_status"),
      insurance_due_on: optional("insurance_due_on"),
      reinstatement_due_on: optional("reinstatement_due_on"),
      emissions_due_on: optional("emissions_due_on"),
      condition_description: optional("condition_description"),
    };

    const year = payload.manufacture_year;

    if (
      year !== null &&
      (!/^\d{1,4}$/.test(year) ||
        Number(year) < 1 ||
        Number(year) > 9999)
    ) {
      setMessage("出廠年份須為 1～9999 的整數，或留空。");
      return;
    }

    if (
      ![payload.displacement_cc, payload.mileage_km].every(
        (value) =>
          value === null ||
          (Number.isFinite(Number(value)) && Number(value) >= 0)
      )
    ) {
      setMessage("排氣量與里程須為非負數，或留空。");
      return;
    }

    if (
      payload.registration_status !== null &&
      !REGISTRATION_STATUSES.some(
        (status) => status === payload.registration_status
      )
    ) {
      setMessage("請選擇有效的車籍狀態。");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();

      const { data, error } = await supabase.rpc(
        "update_vehicle_additional_details",
        {
          p_shop_id: shopId,
          p_vehicle_id: vehicleId,
          p_details: payload,
          p_expected_last_edited_at: lastEditedAt,
        }
      );

      if (error || data !== true) {
        setNeedsReload(true);
        setMessage(
          error
            ? "儲存未確認，請重新載入檢查資料與權限。"
            : "資料已變更或無法更新，請重新載入後再編輯。"
        );
        return;
      }

      window.location.replace(`/inventory/${vehicleId}`);
    } catch {
      setNeedsReload(true);
      setMessage("無法確認儲存結果，請重新載入確認。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border bg-card p-6"
    >
      <h2 className="text-lg font-semibold">選填資料</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        可留空；清空欄位並儲存，會移除原本內容。
      </p>

      <fieldset
        disabled={isSaving || needsReload}
        className="mt-6 grid gap-5 sm:grid-cols-2"
      >
        <legend className="sr-only">編輯車輛選填資料</legend>

        {inputFields.map((field) => (
          <div key={field.name} className="space-y-2">
            <label
              htmlFor={`edit-${field.name}`}
              className="text-sm font-medium"
            >
              {field.label}
            </label>

            <input
              id={`edit-${field.name}`}
              name={field.name}
              type={field.type}
              defaultValue={details[field.name] ?? ""}
              min={
                field.type === "number"
                  ? field.name === "manufacture_year"
                    ? 1
                    : 0
                  : undefined
              }
              max={
                field.name === "manufacture_year"
                  ? 9999
                  : undefined
              }
              step={
                field.type === "number"
                  ? field.name === "manufacture_year"
                    ? "1"
                    : "any"
                  : undefined
              }
              className={inputClass}
            />
          </div>
        ))}

        <div className="space-y-2">
          <label
            htmlFor="edit-registration-status"
            className="text-sm font-medium"
          >
            車籍狀態
          </label>

          <select
            id="edit-registration-status"
            name="registration_status"
            defaultValue={details.registration_status ?? ""}
            className={inputClass}
          >
            <option value="">未設定</option>
            {REGISTRATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <label
            htmlFor="edit-condition-description"
            className="text-sm font-medium"
          >
            車況及故障描述
          </label>

          <textarea
            id="edit-condition-description"
            name="condition_description"
            rows={4}
            defaultValue={details.condition_description ?? ""}
            className="w-full rounded-lg border bg-background p-3 text-base"
          />
        </div>
      </fieldset>

      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          type="submit"
          disabled={isSaving || needsReload}
          className="min-h-11"
        >
          {isSaving ? "儲存中…" : "儲存選填資料"}
        </Button>

        {needsReload && (
          <Button
            type="button"
            variant="outline"
            onClick={() => window.location.reload()}
            className="min-h-11"
          >
            重新載入
          </Button>
        )}
      </div>

      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {message}
      </p>
    </form>
  );
}