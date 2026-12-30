export default function DashboardLoading() {
  return (
    <main
      aria-busy="true"
      className="flex-1 bg-muted/40 p-4 sm:p-8"
    >
      <div className="mx-auto max-w-6xl">
        <p role="status" className="text-sm text-muted-foreground">
          正在載入頁面…
        </p>

        <div
          aria-hidden="true"
          className="mt-6 space-y-6 motion-safe:animate-pulse"
        >
          <div className="h-8 w-40 rounded-lg bg-slate-200" />

          <div className="rounded-xl border bg-card p-5 sm:p-6">
            <div className="h-11 rounded-lg bg-slate-100" />

            <div className="mt-6 divide-y">
              {[1, 2, 3].map((item) => (
                <div key={item} className="space-y-3 py-5">
                  <div className="h-5 w-2/5 rounded bg-slate-200" />
                  <div className="h-4 w-3/5 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}