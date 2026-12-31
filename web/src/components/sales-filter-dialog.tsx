"use client";

import Form from "next/form";
import { useId, useRef, type FormEvent } from "react";
import { SlidersHorizontal, X } from "lucide-react";

type Props = {
  status: "pending" | "delivered";
  q: string;
  pageSize: number;
  sort: string;
  brandId: string;
  minPrice: string;
  maxPrice: string;
  soldFrom: string;
  soldTo: string;
  brands: { id: string; name: string }[];
  sortOptions: readonly {
    value: string;
    label: string;
  }[];
};

const inputClass =
  "min-h-11 w-full rounded-lg border bg-background px-3 text-base";

const buttonClass =
  "min-h-11 rounded-lg border px-4 text-sm font-medium hover:bg-muted";

export function SalesFilterDialog(props: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();

  function clearErrors() {
    for (const name of ["maxPrice", "soldTo"]) {
      const field = formRef.current?.elements.namedItem(name);
      if (field instanceof HTMLInputElement) {
        field.setCustomValidity("");
      }
    }
  }

  function cancel() {
    clearErrors();
    formRef.current?.reset();
    dialogRef.current?.close();
  }

  function resetDefaults() {
    clearErrors();

    const form = formRef.current;
    if (!form) return;

    form.reset();

    const defaults = {
      sort: "sold_desc",
      brandId: "",
      minPrice: "",
      maxPrice: "",
      soldFrom: "",
      soldTo: "",
      pageSize: "20",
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    clearErrors();

    const form = event.currentTarget;
    const values = new FormData(form);
    const minimum = String(values.get("minPrice") ?? "");
    const maximum = String(values.get("maxPrice") ?? "");
    const start = String(values.get("soldFrom") ?? "");
    const end = String(values.get("soldTo") ?? "");

    let errorField: HTMLInputElement | null = null;
    let message = "";

    if (
      minimum !== "" &&
      maximum !== "" &&
      Number(minimum) > Number(maximum)
    ) {
      const field = form.elements.namedItem("maxPrice");
      if (field instanceof HTMLInputElement) {
        errorField = field;
        message = "最高成交價不可小於最低成交價。";
      }
    } else if (start && end && start > end) {
      const field = form.elements.namedItem("soldTo");
      if (field instanceof HTMLInputElement) {
        errorField = field;
        message = "結束日期不可早於開始日期。";
      }
    }

    if (errorField) {
      event.preventDefault();
      errorField.setCustomValidity(message);
      errorField.reportValidity();
      return;
    }

    dialogRef.current?.close();
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls={id}
        className={`inline-flex items-center gap-2 bg-card ${buttonClass}`}
        onClick={() => {
          clearErrors();
          formRef.current?.reset();
          if (!dialogRef.current?.open) {
            dialogRef.current?.showModal();
          }
        }}
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        排序與篩選
      </button>

      <dialog
        ref={dialogRef}
        id={id}
        aria-labelledby={`${id}-title`}
        onCancel={(event) => {
          event.preventDefault();
          cancel();
        }}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[92vw] max-w-xl overflow-hidden rounded-2xl border bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/40"
      >
        <header className="flex items-center justify-between border-b p-5">
          <h2 id={`${id}-title`} className="text-lg font-semibold">
            排序與篩選
          </h2>
          <button
            type="button"
            aria-label="關閉排序與篩選"
            onClick={cancel}
            className="flex size-11 items-center justify-center rounded-lg hover:bg-muted"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <Form
          ref={formRef}
          action="/sales"
          onSubmit={handleSubmit}
          onInput={clearErrors}
          className="flex max-h-[calc(90dvh-5.5rem)] flex-col"
        >
          <input type="hidden" name="status" value={props.status} />
          <input type="hidden" name="q" value={props.q} />
          <input type="hidden" name="page" value="1" />

          <div className="min-h-0 space-y-5 overflow-y-auto p-5">
            <label className="block space-y-2">
              <span className="text-sm font-medium">排序</span>
              <select
                name="sort"
                defaultValue={props.sort}
                className={inputClass}
              >
                {props.sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-medium">品牌</span>
              <select
                name="brandId"
                defaultValue={props.brandId}
                className={inputClass}
              >
                <option value="">全部品牌</option>
                {props.brands.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </label>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                實際成交價區間
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ["minPrice", "最低成交價", props.minPrice],
                  ["maxPrice", "最高成交價", props.maxPrice],
                ].map(([name, label, value]) => (
                  <label key={name} className="block space-y-2">
                    <span className="text-sm text-muted-foreground">
                      {label}
                    </span>
                    <input
                      name={name}
                      type="number"
                      min="0"
                      max="999999999999.99"
                      step="0.01"
                      defaultValue={value}
                      placeholder="不限"
                      className={inputClass}
                    />
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                成交日期區間
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ["soldFrom", "開始日期", props.soldFrom],
                  ["soldTo", "結束日期", props.soldTo],
                ].map(([name, label, value]) => (
                  <label key={name} className="block space-y-2">
                    <span className="text-sm text-muted-foreground">
                      {label}
                    </span>
                    <input
                      name={name}
                      type="date"
                      min="0001-01-01"
                      max="9999-12-31"
                      defaultValue={value}
                      className={inputClass}
                    />
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block space-y-2">
              <span className="text-sm font-medium">每頁筆數</span>
              <input
                name="pageSize"
                type="number"
                min={1}
                max={100}
                step={1}
                required
                defaultValue={props.pageSize}
                className={inputClass}
              />
            </label>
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
              onClick={cancel}
              className={buttonClass}
            >
              取消
            </button>
            <button
              type="submit"
              className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
            >
              套用
            </button>
          </footer>
        </Form>
      </dialog>
    </>
  );
}