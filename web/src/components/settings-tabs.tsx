"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SettingsTabs() {
  const pathname = usePathname();

  const items = [
    { href: "/settings/vehicles", label: "庫存" },
    { href: "/settings/employees", label: "員工" },
  ];

  return (
    <nav
      aria-label="設定子分頁"
      className="mb-6 flex gap-2 border-b pb-4"
    >
      {items.map((item) => {
        const isActive =
          pathname === item.href ||
          pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-lg px-5 text-sm font-medium ${
              isActive
                ? "bg-blue-50 text-blue-700"
                : "border bg-card hover:bg-muted"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}