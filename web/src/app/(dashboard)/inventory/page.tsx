import Link from "next/link";

export default function InventoryPage() {
  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">庫存管理</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              查詢與管理車輛資料。
            </p>
          </div>
          <Link href="/inventory/new" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80">
            新增庫存
          </Link>
        </div>

        <section className="mt-6 rounded-xl border bg-card p-6">
          <p className="text-muted-foreground">
            尚未連接資料庫，庫存清單將於後續加入。
          </p>
        </section>
      </div>
    </main>
  );
}