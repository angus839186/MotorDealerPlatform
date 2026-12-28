"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  userId: string;
  vehicleId: string;
  initialDate: string;
  brands: { id: string; name: string }[];
  models: { id: string; brand_id: string; name: string }[];
};

type Field = {
  name: string;
  label: string;
  type: "text" | "date" | "number";
  min?: number;
  max?: number;
  step?: string;
  defaultValue?: string;
};

export function NewInventoryForm({ shopId, userId, vehicleId, initialDate, brands, models }: Props) {
  const [brandId, setBrandId] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [message, setMessage] = useState("");

  const availableModels = models.filter((model) => model.brand_id === brandId);

  const fields: Field[] = [
    { name: "license_plate", label: "車牌", type: "text" },
    { name: "acquired_on", label: "收購日期", type: "date", defaultValue: initialDate },
    { name: "manufacture_year", label: "出廠年份", type: "number", min: 1, max: 9999, step: "1" },
    { name: "displacement_cc", label: "排氣量（cc）", type: "number", min: 0, step: "any" },
    { name: "mileage_km", label: "里程（km）", type: "number", min: 0, step: "any" },
    { name: "parking_location", label: "停放位置", type: "text" },
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || isSaved) return;

    const formData = new FormData(event.currentTarget);
    const text = (name: string) => String(formData.get(name) ?? "").trim();
    const modelId = text("model_id");

    if (!brands.some((brand) => brand.id === brandId)
      || !models.some((model) => model.id === modelId && model.brand_id === brandId)) {
      setMessage("請選擇有效的品牌與車型。");
      return;
    }

    if (fields.some((field) => !text(field.name)) || !text("condition_description")) {
      setMessage("請填寫所有必填欄位。");
      return;
    }

    const year = Number(text("manufacture_year"));
    const displacement = Number(text("displacement_cc"));
    const mileage = Number(text("mileage_km"));

    if (!Number.isInteger(year) || year < 1 || year > 9999) {
      setMessage("出廠年份必須為 1 至 9999 的整數。");
      return;
    }

    if (![displacement, mileage].every((value) => Number.isFinite(value) && value >= 0)) {
      setMessage("排氣量與里程必須是非負數。");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { error } = await supabase.from("vehicles").insert({
        id: vehicleId,
        shop_id: shopId,
        created_by: userId,
        brand_id: brandId,
        model_id: modelId,
        license_plate: text("license_plate"),
        acquired_on: text("acquired_on"),
        parking_location: text("parking_location"),
        condition_description: text("condition_description"),
        manufacture_year: year,
        displacement_cc: displacement,
        mileage_km: mileage,
      });

      if (error) {
        setMessage(
          error.code === "23505"
            ? "此筆建檔可能已完成，請先確認庫存或請老闆協助確認。"
            : error.code === "42501"
              ? "無法儲存，請確認新增權限及品牌、車型仍可使用。"
              : "無法確認儲存結果，請先確認庫存或請老闆協助確認。"
        );
        return;
      }

      setIsSaved(true);
      setMessage("車輛已新增。");
    } catch {
      setMessage("無法確認儲存結果，請先確認庫存或請老闆協助確認。");
    } finally {
      setIsSaving(false);
    }
  }

  const inputClass = "min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 text-base";

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border bg-card p-6">
      <h2 className="text-lg font-semibold">基本資料</h2>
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

        {fields.map((field) => (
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

        <div className="space-y-2 sm:col-span-2">
          <label htmlFor="condition_description" className="text-sm font-medium">
            車況及故障描述 *
          </label>
          <textarea
            id="condition_description"
            name="condition_description"
            rows={4}
            required
            className="w-full rounded-lg border bg-background p-3 text-base"
          />
        </div>
      </fieldset>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={isSaving || isSaved || !brandId || availableModels.length === 0}
          className="min-h-11"
        >
          {isSaving ? "儲存中…" : isSaved ? "已新增" : "新增車輛"}
        </Button>

        {isSaved && (
          <Button type="button" variant="outline" onClick={() => window.location.reload()} className="min-h-11">
            新增下一台
          </Button>
        )}
      </div>

      <p role="status" className="mt-4 text-sm text-muted-foreground">{message}</p>
    </form>
  );
}