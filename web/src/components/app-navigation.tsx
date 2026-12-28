"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigationItems = [
  { href: "/", label: "營運總覽" },
  { href: "/inventory", label: "庫存管理" },
  { href: "/inventory/new", label: "新增庫存" },
];

export function AppNavigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="主要導覽" className="flex gap-2 lg:flex-col">
      {navigationItems.map((item) => {
        const isActive = pathname === item.href;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors lg:justify-start ${
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}