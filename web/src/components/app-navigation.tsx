"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigationItems = [
  { href: "/", label: "營運總覽" },
  { href: "/inventory", label: "庫存管理" },
  { href: "/inventory/new", label: "新增庫存" },
];
type Props = {
  showEmployeeSettings?: boolean;
  showVehicleSettings?: boolean;
};

export function AppNavigation({ showEmployeeSettings = false, showVehicleSettings = false }: Props) {
  const pathname = usePathname();
  const items = [
    ...navigationItems,
    ...(showEmployeeSettings ? [{ href: "/settings/employees", label: "員工設定" }] : []),
    ...(showVehicleSettings ? [{ href: "/settings/vehicles", label: "車輛選項" }] : []),
  ];

  return (
    <nav aria-label="主要導覽" className="flex flex-wrap gap-2 lg:flex-col">
      {items.map((item) => {
        const isActive = pathname === item.href;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors lg:justify-start ${isActive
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