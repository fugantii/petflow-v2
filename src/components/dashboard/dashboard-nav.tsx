"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenText,
  CalendarCheck,
  ClipboardCheck,
  Dog,
  LayoutDashboard,
  LogIn,
  Pill,
  Settings,
  Users,
  UserSquare2,
  Utensils,
} from "lucide-react";

export interface DashboardNavItem {
  href: string;
  label: string;
  iconKey:
    | "overview"
    | "presence"
    | "checkin"
    | "checkout"
    | "diary"
    | "feeding"
    | "medication"
    | "tutors"
    | "dogs"
    | "team"
    | "settings";
}

interface DashboardNavProps {
  items: DashboardNavItem[];
  variant?: "sidebar" | "mobile";
}

const ICONS = {
  overview: LayoutDashboard,
  presence: CalendarCheck,
  checkin: LogIn,
  checkout: ClipboardCheck,
  diary: BookOpenText,
  feeding: Utensils,
  medication: Pill,
  tutors: UserSquare2,
  dogs: Dog,
  team: Users,
  settings: Settings,
};

export function DashboardNav({
  items,
  variant = "sidebar",
}: DashboardNavProps) {
  const pathname = usePathname();

  if (variant === "mobile") {
    return (
      <nav className="flex items-center gap-1.5 overflow-x-auto border-b border-[#E6D9C8] bg-[#FFFFFF] px-4 py-2 lg:hidden print:hidden">
        {items.map((item) => {
          const Icon = ICONS[item.iconKey];
          const isActive =
            item.href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                isActive
                  ? "bg-[#7C4A21] text-white"
                  : "bg-[#FAF6F0] text-[#3E2723] hover:bg-[#EFE6DA]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="flex-1 space-y-1 p-4">
      {items.map((item) => {
        const Icon = ICONS[item.iconKey];
        const isActive =
          item.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
              isActive
                ? "bg-[#7C4A21] text-white shadow-xs"
                : "text-[#5D4037] hover:bg-[#FAF6F0]"
            }`}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
