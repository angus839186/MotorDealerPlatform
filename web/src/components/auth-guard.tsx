import type { ReactNode } from "react";
import { requireShopAccess } from "@/lib/shop-access";

export async function AuthGuard({ children }: { children: ReactNode }) {
  await requireShopAccess();

  return <>{children}</>;
}