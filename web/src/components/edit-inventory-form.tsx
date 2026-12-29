"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  vehicle: {
    id: string;
    brand_id: string;
    model_id: string;
    license_plate: string;
    acquired_on: string;
    last_edited_at: string | null;
  };
  brands: { id: string; name: string }[];
  models: { id: string; brand_id: string; name: string }[];
};

export function EditInventoryForm({
  shopId,
  vehicle,
  brands,
  models,
}: Props) {
  const [brandId, setBrandId] = useState(vehicle.brand_id);
  const [modelId, setModelId] = useState(vehicle.model_id);
  const [isSaving, setIsSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");

  const availableModels = models.filter(
    (model) => model.brand_id === brandId
  );

  const inputClass =
    "min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 text-base";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || needsReload) return;

    const formData = new FormData(event.currentTarget);
    const licensePlate = String(
      formData.get("license_plate") ?? ""
    ).trim();
    const acquiredOn = String(
      formData.get("acquired_on") ?? ""
    ).trim();

    if (
      !brands.some((brand) => brand.id === brandId) ||
      !availableModels.some((model) => model.id === modelId)
    ) {
      setMessage("請選擇有效的品牌與車型。");
      return;
    }

    if (!licensePlate || !acquiredOn) {
      setMessage("請填寫車牌與收購日期。");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();

      let query = supabase
        .from("vehicles")
        .update({
          brand_id: brandId,
          model_id: modelId,
          license_plate: licensePlate,
          acquired_on: acquiredOn,
        })
        .eq("shop_id", shopId)
        .eq("id", vehicle.id);

      // 只更新開啟表單時的版本，避免覆蓋其他人的修改。
      query =
        vehicle.last_edited_at === null
          ? query.is("last_edited_at", null)
          : query.eq("last_edited_at", vehicle.last_edited_at);

      const { data, error } = await query
        .select("id")
        .maybeSingle();

      if (error || !data) {
        setNeedsReload(true);
        setMessage(
          error
            ? "無法確認儲存結果，請重新載入確認資料與編輯權限。"
            : "資料可能已被其他人更新，或權限已變更，請重新載入確認。"
        );
        return;
      }

      window.location.replace(`/inventory/${vehicle.id}`);
    } catch {
      setNeedsReload(true);
      setMessage(
        "無法確認儲存結果，請重新載入確認，避免重複送出。"
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border bg-card p-6"
    >
      <h2 className="text-lg font-semibold">基本資料</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        以下欄位皆為必填。
      </p>

      <fieldset
        disabled={isSaving || needsReload}
        className="mt-6 grid gap-5 sm:grid-cols-2"
      >
        <legend className="sr-only">編輯車輛基本資料</legend>

        <div className="space-y-2">
          <label htmlFor="brand_id" className="text-sm font-medium">
            品牌 *
          </label>
          <select
            id="brand_id"
            value={brandId}
            onChange={(event) => {
              setBrandId(event.target.value);
              setModelId("");
            }}
            required
            className={inputClass}
          >
            <option value="">請選擇品牌</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="model_id" className="text-sm font-medium">
            車型 *
          </label>
          <select
            id="model_id"
            value={modelId}
            onChange={(event) => setModelId(event.target.value)}
            required
            className={inputClass}
          >
            <option value="">請選擇車型</option>
            {availableModels.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name}
              </option>
            ))}
          </select>
          {brandId && availableModels.length === 0 && (
            <p className="text-sm text-muted-foreground">
              此品牌沒有可選車型，請由老闆先設定。
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="license_plate"
            className="text-sm font-medium"
          >
            車牌 *
          </label>
          <input
            id="license_plate"
            name="license_plate"
            defaultValue={vehicle.license_plate}
            required
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="acquired_on" className="text-sm font-medium">
            收購日期 *
          </label>
          <input
            id="acquired_on"
            name="acquired_on"
            type="date"
            defaultValue={vehicle.acquired_on}
            required
            className={inputClass}
          />
        </div>
      </fieldset>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={isSaving || needsReload}
          className="min-h-11"
        >
          {isSaving ? "儲存中…" : "儲存變更"}
        </Button>

        <Button
          type="button"
          variant="outline"
          disabled={isSaving}
          className="min-h-11"
          onClick={() => {
            window.location.assign(`/inventory/${vehicle.id}`);
          }}
        >
          取消
        </Button>

        {needsReload && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => window.location.reload()}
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