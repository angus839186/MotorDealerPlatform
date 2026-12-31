"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { Trash2 } from "lucide-react";

export type VehicleModel = {
  id: string;
  brand_id: string;
  name: string;
  is_active: boolean;
};

type Props = {
  shopId: string;
  brandId: string;
  isBrandActive: boolean;
  initialModels: VehicleModel[];
};

export function ModelSettings({ shopId, brandId, isBrandActive, initialModels }: Props) {
  const [models, setModels] = useState(initialModels);
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !isBrandActive) return;

    const trimmedName = name.trim();

    if (!trimmedName) {
      setMessage("請輸入車型名稱。");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_models")
        .insert({ shop_id: shopId, brand_id: brandId, name: trimmedName })
        .select("id, brand_id, name, is_active")
        .single();

      if (error || !data) {
        setMessage(
          error?.code === "23505"
            ? "此品牌已有相同車型，請使用現有項目或重新啟用。"
            : "無法確認新增結果，請重新整理後檢查。"
        );
        return;
      }

      setModels((current) => [...current, data]);
      setName("");
      setMessage("車型已新增。");
    } catch {
      setMessage("無法確認新增結果，請確認網路並重新整理後檢查。");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggle(model: VehicleModel) {
    if (isSaving) return;

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_models")
        .update({ is_active: !model.is_active })
        .eq("shop_id", shopId)
        .eq("brand_id", brandId)
        .eq("id", model.id)
        .select("id, brand_id, name, is_active")
        .single();

      if (error || !data) {
        setMessage("無法確認更新結果，請重新整理後檢查。");
        return;
      }

      setModels((current) => current.map((item) => item.id === data.id ? data : item));
      setMessage(data.is_active ? "車型已啟用。" : "車型已停用。");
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
      setMessage("車型名稱須為 1～100 字。");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_models")
        .update({ name: trimmedName })
        .eq("shop_id", shopId)
        .eq("brand_id", brandId)
        .eq("id", editingId)
        .select("id, brand_id, name, is_active")
        .single();

      if (error || !data) {
        setMessage(
          error?.code === "23505"
            ? "此品牌已有相同車型名稱，請使用其他名稱。"
            : "無法確認修改結果，請重新整理後檢查。"
        );
        return;
      }

      setModels((current) =>
        current.map((item) => item.id === data.id ? data : item)
      );
      setEditingId(null);
      setEditingName("");
      setMessage("車型名稱已更新，既有車輛也會顯示新名稱。");
    } catch {
      setMessage("無法確認修改結果，請確認網路並重新整理後檢查。");
    } finally {
      setIsSaving(false);
    }
  }
  async function handleDelete(model: VehicleModel) {
    if (isSaving) return;

    const confirmed = window.confirm(
      `確定刪除車型「${model.name}」？此操作無法復原，已被車輛使用的車型將無法刪除。`
    );

    if (!confirmed) return;

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_models")
        .delete()
        .eq("shop_id", shopId)
        .eq("brand_id", brandId)
        .eq("id", model.id)
        .select("id")
        .single();

      if (error || !data) {
        setMessage(
          error?.code === "23503"
            ? "此車型仍被車輛使用，無法刪除，請改用停用。"
            : "無法確認刪除結果，請重新整理後檢查。"
        );
        return;
      }

      setModels((current) =>
        current.filter((item) => item.id !== data.id)
      );

      if (editingId === data.id) {
        setEditingId(null);
        setEditingName("");
      }

      setMessage("車型已刪除。");
    } catch {
      setMessage("無法確認刪除結果，請確認網路並重新整理後檢查。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="mt-4 rounded-lg bg-muted/30 p-4">
      <h3 className="text-sm font-semibold">車型設定</h3>

      {!isBrandActive && (
        <p className="mt-2 text-sm text-muted-foreground">
          品牌已停用，請先啟用品牌再新增車型。
        </p>
      )}

      <form onSubmit={handleAdd} className="mt-3 space-y-2">
        <label htmlFor={`model-name-${brandId}`} className="text-sm">車型名稱</label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id={`model-name-${brandId}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            disabled={isSaving || !isBrandActive}
            placeholder="輸入車型名稱"
            className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base"
          />
          <Button type="submit" disabled={isSaving || !isBrandActive} className="min-h-11">
            新增車型
          </Button>
        </div>
      </form>

      <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>

      {models.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">尚未建立車型。</p>
      ) : (
        <ul className="mt-4 divide-y">
          {models.map((model) => (
            <li key={model.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="break-words text-sm font-medium">
                    {model.name}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {model.is_active ? "啟用中" : "已停用"}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => {
                      setEditingId(model.id);
                      setEditingName(model.name);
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
                    onClick={() => handleToggle(model)}
                    className="min-h-11"
                  >
                    {model.is_active ? "停用" : "重新啟用"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => handleDelete(model)}
                    aria-label={`刪除車型 ${model.name}`}
                    title="刪除車型"
                    className="min-h-11 min-w-11 text-destructive"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              </div>

              {editingId === model.id && (
                <form onSubmit={handleRename} className="mt-4 space-y-3">
                  <label
                    htmlFor={`edit-model-${model.id}`}
                    className="text-sm font-medium"
                  >
                    修改車型名稱
                  </label>

                  <input
                    id={`edit-model-${model.id}`}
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
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}