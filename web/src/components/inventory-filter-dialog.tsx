"use client";

import { useRef, type FormEvent, type ReactNode } from "react";
import { SlidersHorizontal, X } from "lucide-react";

type Props = {
  formId: string;
  children: ReactNode;
};

export function InventoryFilterDialog({ formId, children }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  function getForm() {
    return dialogRef.current?.querySelector("form");
  }
  function clearPriceRangeError() {
    const maximum = getForm()?.elements.namedItem("maxPrice");

    if (maximum instanceof HTMLInputElement) {
      maximum.setCustomValidity("");
    }
  }

  function validatePriceRange(
    event: FormEvent<HTMLDialogElement>
  ) {
    const form = getForm();
    if (!form) return;

    const minimum = form.elements.namedItem("minPrice");
    const maximum = form.elements.namedItem("maxPrice");

    if (
      !(minimum instanceof HTMLInputElement) ||
      !(maximum instanceof HTMLInputElement)
    ) {
      return;
    }

    maximum.setCustomValidity("");

    if (
      minimum.value !== "" &&
      maximum.value !== "" &&
      Number(minimum.value) > Number(maximum.value)
    ) {
      event.preventDefault();
      maximum.setCustomValidity("最高售價不可小於最低售價。");
      maximum.reportValidity();
    }
  }

  function openDialog() {
    clearPriceRangeError();
    getForm()?.reset();

    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }

  function cancelChanges() {
    clearPriceRangeError();
    getForm()?.reset();
    dialogRef.current?.close();
  }

  function resetDefaults() {
    clearPriceRangeError();
    const form = getForm();
    if (!form) return;

    form.reset();

    const defaults: Record<string, string> = {
      page: "1",
      sort: "acquired_desc",
      brandId: "",
      stockAge: "",
      pageSize: "20",
      minPrice: "",
      maxPrice: "",
    };

    Object.entries(defaults).forEach(([name, value]) => {
      const field = form.elements.namedItem(name);

      if (
        field instanceof HTMLInputElement ||
        field instanceof HTMLSelectElement
      ) {
        field.value = value;
      }
    });
  }

  const buttonClass =
    "min-h-11 rounded-lg border px-4 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700";

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls={`${formId}-dialog`}
        onClick={openDialog}
        className={`inline-flex items-center gap-2 bg-card ${buttonClass}`}
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        排序與篩選
      </button>

      <dialog
        ref={dialogRef}
        onSubmit={validatePriceRange}
        onInput={clearPriceRangeError}
        id={`${formId}-dialog`}
        aria-labelledby={`${formId}-title`}
        onCancel={(event) => {
          event.preventDefault();
          cancelChanges();
        }}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[90vw] max-w-xl overflow-hidden rounded-2xl border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/40"
      >
        <div className="flex max-h-[90dvh] flex-col">
          <header className="flex shrink-0 items-center justify-between border-b p-5">
            <h2 id={`${formId}-title`} className="text-lg font-semibold">
              排序與篩選
            </h2>
            <button
              type="button"
              aria-label="關閉排序與篩選"
              onClick={cancelChanges}
              className="flex size-11 items-center justify-center rounded-lg hover:bg-muted"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {children}
          </div>

          <footer className="grid shrink-0 grid-cols-3 gap-3 border-t p-5">
            <button
              type="button"
              onClick={resetDefaults}
              className={buttonClass}
            >
              重設
            </button>
            <button
              type="button"
              onClick={cancelChanges}
              className={buttonClass}
            >
              取消
            </button>
            <button
              type="submit"
              form={formId}
              className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
            >
              套用
            </button>
          </footer>
        </div>
      </dialog>
    </>
  );
}