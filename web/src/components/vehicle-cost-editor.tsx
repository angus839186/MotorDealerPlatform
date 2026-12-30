"use client";

import { useRef, useState, type FormEvent } from "react";
import { Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

type Props = {
  shopId: string;
  vehicleId: string;
  lastEditedAt: string | null;
  cost: {
    id: string;
    title: string;
    amount: number | string;
  };
};

export function VehicleCostEditor({
  shopId,
  vehicleId,
  lastEditedAt,
  cost,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const saveLock = useRef(false);

  const [title, setTitle] = useState(cost.title);
  const [amount, setAmount] = useState(String(cost.amount));
  const [isSaving, setIsSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [message, setMessage] = useState("");

  const dialogId = `cost-edit-${cost.id}`;
  const inputClass =
    "min-h-11 w-full rounded-lg border bg-background px-3 text-base";

  function openDialog() {
    if (isSaving) return;

    if (!needsReload) {
      setTitle(cost.title);
      setAmount(String(cost.amount));
      setMessage("");
    }

    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }

  function closeDialog() {
    if (isSaving) return;
    dialogRef.current?.close();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveLock.current || needsReload) return;

    const trimmedTitle = title.trim();
    const amountText = amount.trim();

    if (
      !trimmedTitle ||
      Array.from(trimmedTitle).length > 100
    ) {
      setMessage("成本名稱須為 1～100 字。");
      return;
    }

    if (
      !/^\d{1,12}(\.\d{1,2})?$/.test(amountText) ||
      Number(amountText) >= 1000000000000
    ) {
      setMessage("金額須為非負數，最多兩位小數，且小於一兆。");
      return;
    }

    if (
      trimmedTitle === cost.title &&
      Number(amountText) === Number(cost.amount)
    ) {
      setMessage("內容未變更。");
      return;
    }

    saveLock.current = true;
    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc(
        "update_vehicle_cost",
        {
          p_shop_id: shopId,
          p_vehicle_id: vehicleId,
          p_cost_id: cost.id,
          p_title: trimmedTitle,
          p_amount: amountText,
          p_expected_last_edited_at: lastEditedAt,
        }
      );

      if (error || data !== true) {
        setNeedsReload(true);
        setMessage(
          error?.code === "42501"
            ? "目前沒有成本編輯權限，請重新載入確認。"
            : error
              ? "無法確認儲存結果，請重新載入確認。"
              : "資料可能已被更新或刪除，請重新載入後再修改。"
        );
        return;
      }

      window.location.reload();
    } catch {
      setNeedsReload(true);
      setMessage("無法確認儲存結果，請重新載入確認。");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        title="編輯成本"
        aria-label={`編輯成本：${cost.title}`}
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={openDialog}
        disabled={isSaving}
        className="flex size-11 shrink-0 items-center justify-center rounded-lg border hover:bg-muted disabled:opacity-50"
      >
        <Pencil aria-hidden="true" className="size-5" />
      </button>

      <dialog
        ref={dialogRef}
        id={dialogId}
        aria-labelledby={`${dialogId}-title`}
        onCancel={(event) => {
          if (isSaving) {
            event.preventDefault();
          }
        }}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[90vw] max-w-md overflow-y-auto rounded-2xl border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/40"
      >
        <header className="flex items-center justify-between border-b p-5">
          <h3 id={`${dialogId}-title`} className="text-lg font-semibold">
            編輯成本
          </h3>
          <button
            type="button"
            aria-label="關閉成本編輯"
            disabled={isSaving}
            onClick={closeDialog}
            className="flex size-11 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <fieldset
            disabled={isSaving || needsReload}
            className="space-y-4"
          >
            <legend className="sr-only">成本名稱與金額</legend>

            <div className="space-y-2">
              <label
                htmlFor={`${dialogId}-name`}
                className="text-sm font-medium"
              >
                成本名稱
              </label>
              <input
                id={`${dialogId}-name`}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={100}
                className={inputClass}
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor={`${dialogId}-amount`}
                className="text-sm font-medium"
              >
                金額（元）
              </label>
              <input
                id={`${dialogId}-amount`}
                type="number"
                inputMode="decimal"
                min="0"
                max="999999999999.99"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
                className={inputClass}
              />
            </div>
          </fieldset>

          <div className="flex flex-wrap gap-3">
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
              onClick={closeDialog}
              className="min-h-11"
            >
              取消
            </Button>
          </div>

          <p role="status" className="text-sm text-muted-foreground">
            {message}
          </p>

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
        </form>
      </dialog>
    </>
  );
}