import { LogoutButton } from "@/components/logout-button";

export default function AccountStatusPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <section className="w-full max-w-md rounded-xl border bg-card p-6 sm:p-8">
        <p className="text-sm font-medium text-muted-foreground">MotoStock</p>
        <h1 className="mt-2 text-2xl font-bold">目前無法進入車行後台</h1>

        <p className="mt-4 leading-7 text-muted-foreground">
          請聯絡平台管理者確認車行與帳號是否已開通。員工可先向車行老闆確認。
        </p>

        <a href="/" className="mt-6 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">
          設定更新後，重新確認
        </a>

        <div className="mt-4">
          <LogoutButton />
        </div>
      </section>
    </main>
  );
}