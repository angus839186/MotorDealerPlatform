import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type VehiclePageKey = "basic" | "additional" | "costs" | "pricing" | "photos";
export type AccessLevel = "none" | "view" | "edit";

export const requireShopAccess = cache(async () => {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  const { data: members, error: memberError } = await supabase
    .from("shop_members")
    .select("shop_id, role, can_create_vehicle")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(2);

  if (memberError) {
    throw new Error("無法確認車行成員資料，請稍後再試。");
  }

  if (!members || members.length !== 1) {
    redirect("/account-status");
  }

  const membership = members[0];

  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("id, name, status")
    .eq("id", membership.shop_id)
    .maybeSingle();

  if (shopError) {
    throw new Error("無法確認車行狀態，請稍後再試。");
  }

  if (!shop || shop.status !== "active") {
    redirect("/account-status");
  }

  return { supabase, user, membership, shop };
});
const getVehiclePermissionRows = cache(async () => {
  const { supabase, user, shop } = await requireShopAccess();

  const { data, error } = await supabase
    .from("member_page_permissions")
    .select("page_key, access_level")
    .eq("shop_id", shop.id)
    .eq("user_id", user.id)
    .in("page_key", [
      "basic",
      "additional",
      "photos",
      "costs",
      "pricing",
    ]);

  if (error) {
    throw new Error("無法確認分頁權限，請稍後再試。");
  }

  return data ?? [];
});
export const getVehiclePageAccess = cache(
  async (pageKey: VehiclePageKey): Promise<AccessLevel> => {
    const { membership } = await requireShopAccess();

    if (membership.role === "owner") {
      return "edit";
    }

    const pageKeys =
      pageKey === "basic" ||
        pageKey === "additional" ||
        pageKey === "photos"
        ? ["basic", "additional", "photos"]
        : [pageKey];

    const rows = await getVehiclePermissionRows();

    const canEdit = pageKeys.every((key) =>
      rows.some(
        (row) =>
          row.page_key === key &&
          row.access_level === "edit"
      )
    );

    if (canEdit) return "edit";

    const canView = pageKeys.every((key) =>
      rows.some(
        (row) =>
          row.page_key === key &&
          (
            row.access_level === "view" ||
            row.access_level === "edit"
          )
      )
    );

    return canView ? "view" : "none";
  }
);

export async function canCreateVehicle(): Promise<boolean> {
  const { membership } = await requireShopAccess();

  if (membership.role === "owner") return true;

  return (
    membership.can_create_vehicle === true &&
    (await getVehiclePageAccess("basic")) === "edit"
  );
}
export const getSalesPageAccess = cache(
  async (): Promise<AccessLevel> => {
    const { supabase, user, membership, shop } =
      await requireShopAccess();

    if (membership.role === "owner") {
      return "edit";
    }

    const { data, error } = await supabase
      .from("member_page_permissions")
      .select("access_level")
      .eq("shop_id", shop.id)
      .eq("user_id", user.id)
      .eq("page_key", "sales")
      .maybeSingle();

    if (error) {
      throw new Error("無法確認銷售權限，請稍後再試。");
    }

    return data?.access_level === "edit" ||
      data?.access_level === "view"
      ? data.access_level
      : "none";
  }
);