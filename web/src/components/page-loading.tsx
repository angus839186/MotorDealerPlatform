import { LoaderCircle } from "lucide-react";

type Props = {
  label?: string;
  variant?: "list" | "cards";
};

export function PageLoading({
  label = "正在載入頁面…",
  variant = "list",
}: Props) {
  return (
    <div aria-busy="true" className="mt-6 space-y-5">
      <p
        role="status"
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <LoaderCircle
          aria-hidden="true"
          className="size-4 motion-safe:animate-spin"
        />
        {label}
      </p>

      <div
        aria-hidden="true"
        className="space-y-5 motion-safe:animate-pulse"
      >
        {variant === "cards" && (
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="rounded-xl border bg-card p-5"
              >
                <div className="h-4 w-20 rounded bg-muted" />
                <div className="mt-5 h-9 w-24 rounded bg-muted" />
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl border bg-card p-5 sm:p-6">
          <div className="h-10 rounded-lg bg-muted" />

          <div className="mt-4 divide-y">
            {[1, 2, 3].map((item) => (
              <div key={item} className="space-y-3 py-5">
                <div className="h-5 w-2/5 rounded bg-muted" />
                <div className="h-4 w-3/5 rounded bg-muted" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}