"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

type Category = "acquisition_source" | "registration_status" | "preparation_status";

type VehicleOption = {
  id: string;
  name: string;
  is_active: boolean;
};

type Props = {
  shopId: string;
  category: Category;
  title: string;
  initialOptions: VehicleOption[];
};

export function VehicleOptionSettings({ shopId, category, title, initialOptions }: Props) {
  const [options, setOptions] = useState(initialOptions);
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    const trimmedName = name.trim();

    if (!trimmedName) {
      setMessage("請輸入選項名稱。");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_options")
        .insert({ shop_id: shopId, category, name: trimmedName })
        .select("id, name, is_active")
        .single();

      if (error || !data) {
        setMessage(
          error?.code === "23505"
            ? "此分類已有相同選項，請使用現有項目或重新啟用。"
            : "無法確認新增結果，請重新整理後檢查。"
        );
        return;
      }

      setOptions((current) => [...current, data]);
      setName("");
      setMessage("選項已新增。");
    } catch {
      setMessage("無法確認新增結果，請確認網路並重新整理後檢查。");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggle(option: VehicleOption) {
    if (isSaving) return;

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vehicle_options")
        .update({ is_active: !option.is_active })
        .eq("shop_id", shopId)
        .eq("category", category)
        .eq("id", option.id)
        .select("id, name, is_active")
        .single();

      if (error || !data) {
        setMessage("無法確認更新結果，請重新整理後檢查。");
        return;
      }

      setOptions((current) => current.map((item) => item.id === data.id ? data : item));
      setMessage(data.is_active ? "選項已啟用。" : "選項已停用。");
    } catch {
      setMessage("無法確認更新結果，請確認網路並重新整理後檢查。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-xl border bg-card p-6">
      <h2 className="text-lg font-semibold">{title}</h2>

      <form onSubmit={handleAdd} className="mt-4 space-y-3">
        <label htmlFor={`option-${category}`} className="text-sm font-medium">
          選項名稱
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id={`option-${category}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            disabled={isSaving}
            className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background px-3 text-base"
          />
          <Button type="submit" disabled={isSaving} className="min-h-11">
            新增選項
          </Button>
        </div>
      </form>

      <p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>

      {options.length === 0 ? (
        <p className="mt-6 text-muted-foreground">尚未建立選項。</p>
      ) : (
        <ul className="mt-6 divide-y">
          {options.map((option) => (
            <li key={option.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <p className="break-words font-medium">{option.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {option.is_active ? "啟用中" : "已停用"}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => handleToggle(option)}
                className="min-h-11"
              >
                {option.is_active ? "停用" : "重新啟用"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}