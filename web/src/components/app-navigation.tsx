"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  Plus,
  ShoppingBag,
  ChartNoAxesCombined,
  Settings,
} from "lucide-react";

type Props = {
  showEmployeeSettings?: boolean;
  showVehicleSettings?: boolean;
  showCreateVehicle?: boolean;
  showSales?: boolean;
};

export function AppNavigation({
  showCreateVehicle = true,
  showSales = false,
}: Props) {
  const pathname = usePathname();

  const items = [
    {
      href: "/",
      label: "首頁",
      icon: LayoutDashboard,
      visible: true,
      enabled: true,
    },
    {
      href: "/inventory",
      label: "庫存",
      icon: Package,
      visible: true,
      enabled: true,
    },
    {
      href: "/inventory/new",
      label: "新增",
      icon: Plus,
      visible: showCreateVehicle,
      enabled: true,
    },
    {
      href: "/sales",
      label: "銷售",
      icon: ShoppingBag,
      visible: showSales,
      enabled: true,
    },
    {
      href: "/analytics",
      label: "分析",
      icon: ChartNoAxesCombined,
      visible: true,
      enabled: false,
    },
    {
      href: "/settings",
      label: "設定",
      icon: Settings,
      visible: true,
      enabled: true,
    },
  ];
  const desktopItems = [
    "/",
    "/inventory/new",
    "/inventory",
    "/sales",
    "/analytics",
    "/settings",
  ].flatMap((href) => items.filter((item) => item.href === href));

  const mobileItems = [
    "/",
    "/inventory",
    "/inventory/new",
    "/sales",
    "/analytics",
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
        item.enabled &&
        (
          item.href === "/"
            ? pathname === "/"
            : item.href === "/inventory"
              ? pathname.startsWith("/inventory") &&
              pathname !== "/inventory/new"
              : pathname === item.href ||
              pathname.startsWith(`${item.href}/`)
        );

      const Icon = item.icon;
      const isCreate = item.href === "/inventory/new";

      const itemClass =
        `flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base ${isActive
          ? "bg-blue-50 text-blue-700"
          : item.enabled
            ? "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            : "cursor-not-allowed text-slate-300"
        }`;

      const content = (
        <>
          <span
            className={
              isCreate
                ? "flex size-8 items-center justify-center rounded-lg bg-blue-700 text-white lg:size-6 lg:bg-transparent lg:text-current"
                : "flex size-8 items-center justify-center lg:size-6"
            }
          >
            <Icon aria-hidden="true" className="size-6" />
          </span>

          <span className={isActive ? "" : "invisible lg:visible"}>
            {item.label}
            {!item.enabled && (
              <span className="hidden text-xs lg:inline">
                （未開放）
              </span>
            )}
          </span>
        </>
      );

      if (!item.enabled) {
        return (
          <button
            key={item.href}
            type="button"
            disabled
            aria-label={`${item.label}，尚未開放`}
            title={`${item.label}尚未開放`}
            className={itemClass}
          >
            {content}
          </button>
        );
      }

      return (
        <Link
          key={item.href}
          href={item.href}
          aria-label={item.label}
          aria-current={isActive ? "page" : undefined}
          title={item.label}
          className={itemClass}
        >
          {content}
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
        {renderItems(mobileItems)}
      </nav>
    </>
  );
}