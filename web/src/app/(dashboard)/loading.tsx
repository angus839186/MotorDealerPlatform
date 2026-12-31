import { PageLoading } from "@/components/page-loading";

export default function DashboardLoading() {
  return (
    <main className="flex-1 bg-muted/40 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <PageLoading />
      </div>
    </main>
  );
}