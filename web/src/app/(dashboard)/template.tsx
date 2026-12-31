import type { ReactNode } from "react";

export default function DashboardTemplate({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="motostock-page-enter flex min-w-0 flex-1 flex-col">
      {children}
    </div>
  );
}