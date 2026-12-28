"use server";

import { revalidatePath } from "next/cache";
import { requireShopAccess } from "@/lib/shop-access";
import { createAdminClient } from "@/lib/supabase/admin";

type ActionResult = {
  ok: boolean;
  message: string;
};

export async function createEmployee(
  formData: FormData
): Promise<ActionResult> {
  // 使用登入者的身分確認車行，不接受前端指定車行或角色
  const { membership, shop } = await requireShopAccess();

  if (membership.role !== "owner") {
    return { ok: false, message: "只有車行老闆可以新增員工。" };
  }

  const nameValue = formData.get("display_name");
  const usernameValue = formData.get("username");
  const passwordValue = formData.get("password");

  const displayName =
    typeof nameValue === "string" ? nameValue.trim() : "";
  const username =
    typeof usernameValue === "string"
      ? usernameValue.trim().toLowerCase()
      : "";
  const password =
    typeof passwordValue === "string" ? passwordValue : "";

  if (displayName.length < 1 || displayName.length > 80) {
    return { ok: false, message: "員工名稱必須為 1～80 字。" };
  }

  if (!/^[a-z][a-z0-9_]{2,31}$/.test(username)) {
    return {
      ok: false,
      message: "帳號須為 3～32 字元，以英文字母開頭，可包含數字及底線。",
    };
  }

  if (
    password.length < 12 ||
    password.length > 64 ||
    new TextEncoder().encode(password).length > 72
  ) {
    return {
      ok: false,
      message: "密碼須為 12～64 字元；若包含中文，總長度不得超過 72 位元組。",
    };
  }

  try {
    const admin = createAdminClient();

    const { data: existing, error: lookupError } = await admin
      .from("shop_members")
      .select("user_id")
      .eq("username", username)
      .maybeSingle();

    if (lookupError) {
      return {
        ok: false,
        message: "無法確認帳號是否可用，請稍後再試。",
      };
    }

    if (existing) {
      return { ok: false, message: "此帳號已被使用，請更換帳號。" };
    }

    // 這是系統內部識別，不需要員工提供或驗證 Email
    const { data, error: accountError } =
      await admin.auth.admin.createUser({
        email: `${username}@staff.motostock.invalid`,
        password,
        email_confirm: true,
      });

    if (accountError || !data.user) {
      const duplicate =
        accountError?.code === "email_exists" ||
        accountError?.code === "user_already_exists";

      return {
        ok: false,
        message: duplicate
          ? "此帳號已被使用，或有未完成的建帳紀錄，請先聯絡平台管理者確認。"
          : accountError?.code === "weak_password"
            ? "密碼未符合登入服務的要求，請更換密碼。"
            : "無法建立登入帳號，請確認管理員金鑰與服務狀態。",
      };
    }

    const employeeId = data.user.id;

    const { error: memberError } = await admin
      .from("shop_members")
      .insert({
        shop_id: shop.id,
        user_id: employeeId,
        role: "staff",
        display_name: displayName,
        username,
        is_active: true,
        can_create_vehicle: false,
      });

    if (memberError) {
      // 寫入回應可能因網路中斷而未確認，先查詢實際結果
      const { data: savedMember, error: checkError } = await admin
        .from("shop_members")
        .select("shop_id, username, role")
        .eq("user_id", employeeId)
        .maybeSingle();

      if (checkError) {
        return {
          ok: false,
          message: "建帳結果尚未確認，請先重新整理人員清單，並聯絡平台管理者確認。",
        };
      }

      const savedCorrectly =
        savedMember != null &&
        savedMember.shop_id === shop.id &&
        savedMember.username === username &&
        savedMember.role === "staff";

      if (!savedCorrectly) {
        if (savedMember) {
          return {
            ok: false,
            message: "成員資料不符合預期，請聯絡平台管理者確認。",
          };
        }

        // 僅清除這次剛建立、且尚未綁定成員資料的登入身分
        const { error: cleanupError } =
          await admin.auth.admin.deleteUser(employeeId);

        return {
          ok: false,
          message: cleanupError
            ? "建帳未完整完成，請聯絡平台管理者確認，暫勿重複建立。"
            : memberError.code === "23505"
              ? "此帳號已被使用，請更換帳號。"
              : "無法建立員工資料，本次登入帳號已清除，請稍後再試。",
        };
      }
    }
  } catch {
    return {
      ok: false,
      message: "建帳結果未確認，請先重新整理人員清單，確認後再操作。",
    };
  }

  revalidatePath("/settings/employees");

  return {
    ok: true,
    message: "員工已建立，請在下方設定操作權限。",
  };
}
export async function resetEmployeePassword(
  employeeId: string,
  password: string
): Promise<ActionResult> {
  const { supabase, membership, shop } = await requireShopAccess();

  if (membership.role !== "owner") {
    return { ok: false, message: "只有車行老闆可以重設員工密碼。" };
  }

  if (
    typeof employeeId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(employeeId)
  ) {
    return { ok: false, message: "員工資料無效。" };
  }

  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 64 ||
    new TextEncoder().encode(password).length > 72
  ) {
    return {
      ok: false,
      message: "密碼須為 12～64 字元；若包含中文，總長度不得超過 72 位元組。",
    };
  }

  try {
    // 確認操作對象是自己車行的員工
    const { data: employee, error: employeeError } = await supabase
      .from("shop_members")
      .select("user_id")
      .eq("shop_id", shop.id)
      .eq("user_id", employeeId)
      .eq("role", "staff")
      .maybeSingle();

    if (employeeError || !employee) {
      return {
        ok: false,
        message: "無法確認此員工，請重新整理後再試。",
      };
    }

    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.updateUserById(
      employee.user_id,
      { password }
    );

    if (error || !data.user) {
      return {
        ok: false,
        message: error?.code === "weak_password"
          ? "密碼未符合登入服務的要求，請更換密碼。"
          : "密碼更新未確認，請稍後確認或重新設定。",
      };
    }

    return {
      ok: true,
      message: "密碼已更新，請將新密碼提供給員工。",
    };
  } catch {
    return {
      ok: false,
      message: "密碼更新結果未確認，請稍後確認或重新設定。",
    };
  }
}

export async function setEmployeeActive(
  employeeId: string,
  isActive: boolean
): Promise<ActionResult> {
  const { membership, shop } = await requireShopAccess();

  if (membership.role !== "owner") {
    return { ok: false, message: "只有車行老闆可以調整員工狀態。" };
  }

  if (
    typeof employeeId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(employeeId) ||
    typeof isActive !== "boolean"
  ) {
    return { ok: false, message: "員工資料或狀態無效。" };
  }

  try {
    const admin = createAdminClient();

    const { data, error } = await admin
      .from("shop_members")
      .update({ is_active: isActive })
      .eq("shop_id", shop.id)
      .eq("user_id", employeeId)
      .eq("role", "staff")
      .select("is_active")
      .maybeSingle();

    if (error || !data || data.is_active !== isActive) {
      return {
        ok: false,
        message: "狀態更新未確認，請重新整理後檢查。",
      };
    }
  } catch {
    return {
      ok: false,
      message: "狀態更新結果未確認，請重新整理後檢查。",
    };
  }

  revalidatePath("/settings/employees");

  return {
    ok: true,
    message: isActive ? "員工已啟用。" : "員工已停用。",
  };
}