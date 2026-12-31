"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const pages = [
  { key: "basic", label: "概況" },
  { key: "costs", label: "成本" },
  { key: "pricing", label: "售價" },
  { key: "sales", label: "銷售" },
] as const;

type PageKey = (typeof pages)[number]["key"];
type AccessLevel = "none" | "view" | "edit";
type PermissionRow = {
  page_key: string;
  access_level: string;
};

type Props = {
  shopId: string;
  userId: string;
  permissions: PermissionRow[];
};

export function EmployeePermissionsForm({
  shopId,
  userId,
  permissions,
}: Props) {
  function getAccess(pageKey: string): AccessLevel {
    const value = permissions.find(
      (row) => row.page_key === pageKey
    )?.access_level;

    return value === "view" || value === "edit"
      ? value
      : "none";
  }

  function getOverviewAccess(): AccessLevel {
    const levels = [
      getAccess("basic"),
      getAccess("additional"),
      getAccess("photos"),
    ];

    if (levels.every((level) => level === "edit")) {
      return "edit";
    }

    if (levels.every((level) => level !== "none")) {
      return "view";
    }

    return "none";
  }

  const [values, setValues] =
    useState<Record<PageKey, AccessLevel>>(() => ({
      basic: getOverviewAccess(),
      costs: getAccess("costs"),
      pricing: getAccess("pricing"),
      sales: getAccess("sales"),
    }));

  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setIsSaving(true);
    setMessage("");

    try {
      const supabase = createClient();

      const rows = pages.flatMap((page) => {
        const keys =
          page.key === "basic"
            ? ["basic", "additional", "photos"]
            : [page.key];

        return keys.map((key) => ({
          shop_id: shopId,
          user_id: userId,
          page_key: key,
          access_level: values[page.key],
        }));
      });

      const { data, error } = await supabase
        .from("member_page_permissions")
        .upsert(rows, {
          onConflict: "shop_id,user_id,page_key",
        })
        .select("page_key");

      if (error || data?.length !== rows.length) {
        setMessage(
          "儲存結果未確認，請重新整理後檢查或重試。"
        );
        return;
      }

      setMessage("權限已儲存，請員工重新整理頁面。");
    } catch {
      setMessage(
        "無法確認儲存結果，請確認網路並重新整理後檢查。"
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4">
      <p className="mb-4 text-sm text-muted-foreground">
        概況統一控制基本資料、選填資料與照片。
      </p>

      <fieldset
        disabled={isSaving}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <legend className="sr-only">
          車輛與銷售操作權限
        </legend>

        {pages.map((page) => (
          <div key={page.key} className="space-y-2">
            <label
              htmlFor={`${userId}-${page.key}`}
              className="text-sm font-medium"
            >
              {page.label}
            </label>

            <select
              id={`${userId}-${page.key}`}
              value={values[page.key]}
              onChange={(event) => {
                const value = event.target.value;

                if (
                  value !== "none" &&
                  value !== "view" &&
                  value !== "edit"
                ) {
                  return;
                }

                setValues((current) => ({
                  ...current,
                  [page.key]: value,
                }));
                setMessage("");
              }}
              className="min-h-11 w-full rounded-lg border bg-background px-3 text-base"
            >
              <option value="none">不可存取</option>
              <option value="view">僅查看</option>
              <option value="edit">可編輯</option>
            </select>
          </div>
        ))}
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={isSaving}
          className="min-h-11"
        >
          {isSaving ? "儲存中…" : "儲存權限"}
        </Button>

        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      </div>
    </form>
  );
}