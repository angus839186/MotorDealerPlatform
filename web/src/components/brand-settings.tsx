"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { ModelSettings, type VehicleModel } from "@/components/model-settings";

type Brand = {
  id: string;
  name: string;
  is_active: boolean;
};

type Props = {
  shopId: string;
  initialBrands: Brand[];
  initialModels: VehicleModel[];
};

export function BrandSettings({ shopId, initialBrands, initialModels }: Props) {
  const [brands, setBrands] = useState(initialBrands);
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    const trimmedName = name.trim();

    if (!trimmedName) {
      setMessage("請輸入品牌名稱。");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_brands")
        .insert({ shop_id: shopId, name: trimmedName })
        .select("id, name, is_active")
        .single();

      if (error || !data) {
        setMessage(
          error?.code === "23505"
            ? "此品牌已存在，請使用現有項目；若已停用，可重新啟用。"
            : "無法確認新增結果，請重新整理後檢查。"
        );
        return;
      }

      setBrands((current) => [...current, data]);
      setName("");
      setMessage("品牌已新增。");
    } catch {
      setMessage("無法確認新增結果，請確認網路並重新整理後檢查。");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggle(brand: Brand) {
    if (isSaving) return;

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_brands")
        .update({ is_active: !brand.is_active })
        .eq("shop_id", shopId)
        .eq("id", brand.id)
        .select("id, name, is_active")
        .single();

      if (error || !data) {
        setMessage("無法確認更新結果，請重新整理後檢查。");
        return;
      }

      setBrands((current) => current.map((item) => item.id === data.id ? data : item));
      setMessage(data.is_active ? "品牌已啟用。" : "品牌已停用。");
    } catch {
      setMessage("無法確認更新結果，請確認網路並重新整理後檢查。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-xl border bg-card p-6">
      <h2 className="text-lg font-semibold">品牌設定</h2>

      <form onSubmit={handleAdd} className="mt-4 space-y-3">
        <label htmlFor="brand-name" className="text-sm font-medium">品牌名稱</label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="brand-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            disabled={isSaving}
            placeholder="例如 SYM、YAMAHA"
            className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base"
          />
          <Button type="submit" disabled={isSaving} className="min-h-11">
            新增品牌
          </Button>
        </div>
      </form>

      <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>

      {brands.length === 0 ? (
        <p className="mt-6 text-muted-foreground">尚未建立品牌。</p>
      ) : (
        <ul className="mt-6 divide-y">
          {brands.map((brand) => (
            <li key={brand.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="break-words font-medium">{brand.name}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {brand.is_active ? "啟用中" : "已停用"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSaving}
                  onClick={() => handleToggle(brand)}
                  className="min-h-11"
                >
                  {brand.is_active ? "停用" : "重新啟用"}
                </Button>
              </div>

              <ModelSettings
                shopId={shopId}
                brandId={brand.id}
                isBrandActive={brand.is_active}
                initialModels={initialModels.filter((model) => model.brand_id === brand.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}