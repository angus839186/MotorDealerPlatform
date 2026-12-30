"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  userId: string;
  initialCanCreate: boolean;
};

export function CreateVehiclePermission({ shopId, userId, initialCanCreate }: Props) {
  const [canCreate, setCanCreate] = useState(initialCanCreate);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function handleToggle() {
    if (isSaving) return;

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("shop_members")
        .update({ can_create_vehicle: !canCreate })
        .eq("shop_id", shopId)
        .eq("user_id", userId)
        .eq("role", "staff")
        .select("can_create_vehicle")
        .single();

      if (error || !data) {
        setMessage("無法確認更新結果，請重新整理後檢查。");
        return;
      }

      setCanCreate(data.can_create_vehicle);
      setMessage("新增車輛開關已儲存，員工仍需具備概況可編輯權限。");
    } catch {
      setMessage("無法確認更新結果，請確認網路並重新整理後檢查。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mt-4 rounded-lg border p-4">
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={canCreate}
          disabled={isSaving}
          onChange={handleToggle}
          className="size-5"
        />
        允許新增車輛
      </label>
      <p className="mt-1 text-xs leading-6 text-muted-foreground">
        此開關變更後立即儲存。員工必須同時具備下方「概況：可編輯」權限，
        才能新增車輛；成本與售價依各自權限決定是否能填寫。
      </p>
      <p role="status" className="mt-2 text-sm text-muted-foreground">
        {isSaving ? "儲存中…" : message}
      </p>
    </div>
  );
}