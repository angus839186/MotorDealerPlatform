import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EmployeePermissionsForm } from "@/components/employee-permissions-form";
import { CreateVehiclePermission } from "@/components/create-vehicle-permission";
import { CreateEmployeeForm } from "@/components/create-employee-form";
import { EmployeeAccountControls } from "@/components/employee-account-controls";

export default function EmployeesPage() {
  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-bold">員工設定</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          管理車行員工與車輛分頁權限。
        </p>

        <Suspense fallback={<p className="mt-6 text-muted-foreground">載入成員資料中…</p>}>
          <EmployeeList />
        </Suspense>
      </div>
    </main>
  );
}

async function EmployeeList() {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) redirect("/login");

  const { data: memberships, error: membershipError } = await supabase
    .from("shop_members")
    .select("shop_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(2);

  if (membershipError) {
    throw new Error("無法確認成員資格，請稍後再試。");
  }

  if (!memberships || memberships.length !== 1) {
    redirect("/account-status");
  }

  const membership = memberships[0];

  if (membership.role !== "owner") {
    return (
      <p className="mt-6 rounded-xl border bg-card p-6 text-muted-foreground">
        此功能僅供車行老闆使用。
      </p>
    );
  }

  const { data: shop, error: shopError } = await supabase
    .from("shops")
    .select("name, status")
    .eq("id", membership.shop_id)
    .maybeSingle();

  if (shopError) {
    throw new Error("無法確認車行狀態，請稍後再試。");
  }

  if (!shop || shop.status !== "active") {
    redirect("/account-status");
  }

  const { data: employees, error: employeesError } = await supabase
    .from("shop_members")
    .select("user_id, display_name, username, is_active, can_create_vehicle")
    .eq("shop_id", membership.shop_id)
    .eq("role", "staff")
    .order("display_name");

  if (employeesError) {
    throw new Error("無法讀取員工清單，請稍後再試。");
  }
  const { data: permissions, error: permissionsError } = await supabase
    .from("member_page_permissions")
    .select("user_id, page_key, access_level")
    .eq("shop_id", membership.shop_id);

  if (permissionsError) {
    throw new Error("無法讀取員工權限，請稍後再試。");
  }

  return (
    <>
      <CreateEmployeeForm />
      <section className="mt-6 rounded-xl border bg-card p-6">
        <h2 className="text-lg font-semibold">{shop.name}</h2>

        {!employees?.length ? (
          <p className="mt-4 text-muted-foreground">目前沒有員工。</p>
        ) : (
          <ul className="mt-4 divide-y">
            {employees.map((employee) => (
              <li key={employee.user_id} className="py-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-medium">{employee.display_name}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      帳號：{employee.username ?? "既有 Email 帳號"}
                    </p>
                  </div>
                  <span className="rounded-md bg-muted px-3 py-1 text-sm text-muted-foreground">
                    {employee.is_active ? "啟用中" : "已停用"}
                  </span>
                </div>
                <EmployeeAccountControls
                  userId={employee.user_id}
                  isActive={employee.is_active}
                />
                <CreateVehiclePermission
                  shopId={membership.shop_id}
                  userId={employee.user_id}
                  initialCanCreate={employee.can_create_vehicle}
                />
                <EmployeePermissionsForm
                  shopId={membership.shop_id}
                  userId={employee.user_id}
                  permissions={(permissions ?? []).filter((row) => row.user_id === employee.user_id)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}