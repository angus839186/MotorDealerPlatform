"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Motorbike,
  Plus,
  Users,
  Settings,
} from "lucide-react";

type Props = {
  showEmployeeSettings?: boolean;
  showVehicleSettings?: boolean;
  showCreateVehicle?: boolean;
};

export function AppNavigation({
  showEmployeeSettings = false,
  showVehicleSettings = false,
  showCreateVehicle = true,
}: Props) {
  const pathname = usePathname();

  const items = [
    {
      href: "/",
      label: "首頁",
      icon: LayoutDashboard,
      visible: true,
    },
    {
      href: "/inventory",
      label: "車輛",
      icon: Motorbike,
      visible: true,
    },
    {
      href: "/inventory/new",
      label: "新增",
      icon: Plus,
      visible: showCreateVehicle,
    },
    {
      href: "/settings/employees",
      label: "人員",
      icon: Users,
      visible: showEmployeeSettings,
    },
    {
      href: "/settings/vehicles",
      label: "設定",
      icon: Settings,
      visible: showVehicleSettings,
    },
  ];
  const desktopItems = [
    "/",
    "/inventory/new",
    "/inventory",
    "/settings/employees",
    "/settings/vehicles",
  ].flatMap((href) => items.filter((item) => item.href === href));

  function renderItems(navigationItems: typeof items) {
    return navigationItems.map((item) => {
      if (!item.visible) {
        return (
          <span
            key={item.href}
            aria-hidden="true"
            className="lg:hidden"
          />
        );
      }

      const isActive =
        item.href === "/"
          ? pathname === "/"
          : item.href === "/inventory"
            ? pathname.startsWith("/inventory") &&
            pathname !== "/inventory/new"
            : pathname === item.href ||
            pathname.startsWith(`${item.href}/`);

      const Icon = item.icon;
      const isCreate = item.href === "/inventory/new";

      return (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive ? "page" : undefined}
          className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base ${isActive
              ? "bg-blue-50 text-blue-700"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
        >
          <span
            className={
              isCreate
                ? "flex size-8 items-center justify-center rounded-lg bg-blue-700 text-white lg:size-6 lg:bg-transparent lg:text-current"
                : "flex size-8 items-center justify-center lg:size-6"
            }
          >
            <Icon aria-hidden="true" className="size-6" />
          </span>

          <span>{item.label}</span>
        </Link>
      );
    });
  }

  return (
    <>
      <nav
        aria-label="電腦主要導覽"
        className="hidden lg:flex lg:flex-col lg:gap-2"
      >
        {renderItems(desktopItems)}
      </nav>

      <nav
        aria-label="手機主要導覽"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-white px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:hidden"
      >
        {renderItems(items)}
      </nav>
    </>
  );
}