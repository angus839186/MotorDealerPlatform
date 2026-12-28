import Link from "next/link";

export default function NewInventoryPage() {
  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/inventory" className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground">
          ← 返回庫存管理
        </Link>

        <h1 className="mt-4 text-2xl font-bold">新增庫存</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          建立車輛基本資料。
        </p>

        <section className="mt-6 rounded-xl border bg-card p-6">
          <p className="text-muted-foreground">
            車輛建檔表單將於後續加入。
          </p>
        </section>
      </div>
    </main>
  );
}