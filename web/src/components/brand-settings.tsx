"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { ModelSettings, type VehicleModel } from "@/components/model-settings";
import { Trash2 } from "lucide-react";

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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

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
  async function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !editingId) return;

    const trimmedName = editingName.trim();

    if (!trimmedName || trimmedName.length > 100) {
      setMessage("品牌名稱須為 1～100 字。");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_brands")
        .update({ name: trimmedName })
        .eq("shop_id", shopId)
        .eq("id", editingId)
        .select("id, name, is_active")
        .single();

      if (error || !data) {
        setMessage(
          error?.code === "23505"
            ? "此品牌名稱已存在，請使用其他名稱。"
            : "無法確認修改結果，請重新整理後檢查。"
        );
        return;
      }

      setBrands((current) =>
        current.map((item) => item.id === data.id ? data : item)
      );
      setEditingId(null);
      setEditingName("");
      setMessage("品牌名稱已更新，既有車輛也會顯示新名稱。");
    } catch {
      setMessage("無法確認修改結果，請確認網路並重新整理後檢查。");
    } finally {
      setIsSaving(false);
    }
  }
  async function handleDelete(brand: Brand) {
    if (isSaving) return;

    const confirmed = window.confirm(
      `確定刪除品牌「${brand.name}」？此操作無法復原，仍有車型或車輛引用的品牌將無法刪除。`
    );

    if (!confirmed) return;

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_brands")
        .delete()
        .eq("shop_id", shopId)
        .eq("id", brand.id)
        .select("id")
        .single();

      if (error || !data) {
        setMessage(
          error?.code === "23503"
            ? "此品牌仍有車型或車輛引用，無法刪除。請先處理未使用的車型，或改用停用。"
            : "無法確認刪除結果，請重新整理後檢查。"
        );
        return;
      }

      setBrands((current) =>
        current.filter((item) => item.id !== data.id)
      );

      if (editingId === data.id) {
        setEditingId(null);
        setEditingName("");
      }

      setMessage("品牌已刪除。");
    } catch {
      setMessage("無法確認刪除結果，請確認網路並重新整理後檢查。");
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
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => {
                      setEditingId(brand.id);
                      setEditingName(brand.name);
                      setMessage("");
                    }}
                    className="min-h-11"
                  >
                    修改名稱
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => handleToggle(brand)}
                    className="min-h-11"
                  >
                    {brand.is_active ? "停用" : "重新啟用"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => handleDelete(brand)}
                    aria-label={`刪除品牌 ${brand.name}`}
                    title="刪除品牌"
                    className="min-h-11 min-w-11 text-destructive"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              </div>
              {editingId === brand.id && (
                <form onSubmit={handleRename} className="mt-4 space-y-3">
                  <label
                    htmlFor={`edit-brand-${brand.id}`}
                    className="text-sm font-medium"
                  >
                    修改品牌名稱
                  </label>

                  <input
                    id={`edit-brand-${brand.id}`}
                    value={editingName}
                    onChange={(event) => setEditingName(event.target.value)}
                    required
                    maxLength={100}
                    disabled={isSaving}
                    className="min-h-11 w-full rounded-lg border bg-background px-3 text-base"
                  />

                  <p className="text-sm text-muted-foreground">
                    修改後，既有車輛也會顯示新名稱。
                  </p>

                  <div className="flex gap-2">
                    <Button type="submit" disabled={isSaving}>
                      儲存名稱
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSaving}
                      onClick={() => {
                        setEditingId(null);
                        setEditingName("");
                      }}
                    >
                      取消
                    </Button>
                  </div>
                </form>
              )}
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