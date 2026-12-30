import type { ReactNode } from "react";
import { Suspense } from "react";
import { DashboardNavigation } from "@/components/dashboard-navigation";
import { AuthGuard } from "@/components/auth-guard";
import Link from "next/link";
import { Settings } from "lucide-react";
import { VehicleNotifications } from "@/components/vehicle-notifications";


export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">確認登入狀態中…</p>}>
      <AuthGuard>
        <div className="flex min-h-dvh flex-1 flex-col bg-slate-50 text-slate-900 lg:flex-row">

          <aside className="border-b bg-white p-4 lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:p-6">
            <div className="mb-4 flex items-center gap-3 lg:mb-8">
              <span className="flex size-10 items-center justify-center rounded-lg bg-blue-700 font-bold text-white">
                M
              </span>
              <div>
                <p className="text-lg font-bold">MotoStock</p>
                <p className="text-xs text-muted-foreground">機車庫存管理平台</p>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1 lg:hidden">
                <Suspense fallback={null}>
                  <VehicleNotifications />
                </Suspense>

                <Link
                  href="/settings"
                  aria-label="開啟設定"
                  title="設定"
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  <Settings aria-hidden="true" className="size-5" />
                </Link>
              </div>
            </div>

            <Suspense fallback={<p className="text-sm text-muted-foreground">載入導覽中…</p>}>
              <DashboardNavigation />
            </Suspense>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
            {children}
          </div>
        </div>
      </AuthGuard>
    </Suspense>
  );
}