import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center bg-muted/40 p-6">
      <section className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-sm sm:p-8">
        <p className="text-sm font-medium text-muted-foreground">機車庫存管理平台</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">MotoStock</h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          集中管理車輛資料、庫存、成本與照片。
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button className="min-h-11">新增庫存</Button>
          <Button variant="outline" className="min-h-11">查看庫存</Button>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          目前為介面確認，按鈕功能將於後續加入。
        </p>
      </section>
    </main>
  );
}
