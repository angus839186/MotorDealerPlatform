import type { ReactNode } from "react";
import { requireShopAccess } from "@/lib/shop-access";
import { SessionIdleGuard } from "@/components/session-idle-guard";

export async function AuthGuard({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = await requireShopAccess();

  return (
    <SessionIdleGuard key={user.id} userId={user.id}>
      {children}
    </SessionIdleGuard>
  );
}