"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bath,
  BookOpenText,
  Bot,
  Briefcase,
  CalendarCheck,
  ClipboardCheck,
  ClipboardList,
  Dog,
  FileSignature,
  FileText,
  Inbox,
  LayoutDashboard,
  LogIn,
  MessageSquare,
  Pill,
  Settings,
  ShoppingBag,
  Tv,
  Users,
  UserSquare2,
  Utensils,
  Wallet,
} from "lucide-react";

export interface DashboardNavItem {
  href: string;
  label: string;
  badgeCount?: number;
  iconKey:
    | "overview"
    | "intelligence"
    | "presence"
    | "checkin"
    | "checkout"
    | "diary"
    | "feeding"
    | "medication"
    | "baths"
    | "orders"
    | "tv"
    | "tutors"
    | "dogs"
    | "contracts"
    | "finance"
    | "store"
    | "hr"
    | "payslips"
    | "messages"
    | "notes"
    | "nescau"
    | "team"
    | "settings";
}

interface DashboardNavProps {
  items: DashboardNavItem[];
  variant?: "sidebar" | "mobile";
}

const ICONS = {
  overview: LayoutDashboard,
  intelligence: BarChart3,
  presence: CalendarCheck,
  checkin: LogIn,
  checkout: ClipboardCheck,
  diary: BookOpenText,
  feeding: Utensils,
  medication: Pill,
  baths: Bath,
  orders: Inbox,
  tv: Tv,
  tutors: UserSquare2,
  dogs: Dog,
  contracts: FileSignature,
  finance: Wallet,
  store: ShoppingBag,
  hr: Briefcase,
  payslips: FileText,
  messages: MessageSquare,
  notes: ClipboardList,
  nescau: Bot,
  team: Users,
  settings: Settings,
};

export function DashboardNav({
  items,
  variant = "sidebar",
}: DashboardNavProps) {
  const pathname = usePathname();
  const initialUnreadMessages =
    items.find((i) => i.iconKey === "messages")?.badgeCount ?? 0;
  const initialPendingOrders =
    items.find((i) => i.iconKey === "orders")?.badgeCount ?? 0;
  const initialPendingInsights =
    items.find((i) => i.iconKey === "intelligence")?.badgeCount ?? 0;
  const [liveUnreadMessages, setLiveUnreadMessages] = useState<number>(
    initialUnreadMessages
  );
  const [livePendingOrders, setLivePendingOrders] =
    useState<number>(initialPendingOrders);
  const [livePendingInsights, setLivePendingInsights] = useState<number>(
    initialPendingInsights
  );

  useEffect(() => {
    setLiveUnreadMessages(initialUnreadMessages);
  }, [initialUnreadMessages]);

  useEffect(() => {
    setLivePendingOrders(initialPendingOrders);
  }, [initialPendingOrders]);

  useEffect(() => {
    setLivePendingInsights(initialPendingInsights);
  }, [initialPendingInsights]);

  useEffect(() => {
    const handleUnreadUpdate = (event: Event) => {
      const custom = event as CustomEvent<{ count?: number }>;
      if (typeof custom.detail?.count === "number") {
        setLiveUnreadMessages(Math.max(0, custom.detail.count));
      }
    };
    const handlePendingOrdersUpdate = (event: Event) => {
      const custom = event as CustomEvent<{ count?: number }>;
      if (typeof custom.detail?.count === "number") {
        setLivePendingOrders(Math.max(0, custom.detail.count));
      }
    };
    const handlePendingInsightsUpdate = (event: Event) => {
      const custom = event as CustomEvent<{ count?: number }>;
      if (typeof custom.detail?.count === "number") {
        setLivePendingInsights(Math.max(0, custom.detail.count));
      }
    };
    window.addEventListener("petflow:unread-messages", handleUnreadUpdate);
    window.addEventListener(
      "petflow:pending-orders",
      handlePendingOrdersUpdate
    );
    window.addEventListener(
      "petflow:pending-insights",
      handlePendingInsightsUpdate
    );
    return () => {
      window.removeEventListener(
        "petflow:unread-messages",
        handleUnreadUpdate
      );
      window.removeEventListener(
        "petflow:pending-orders",
        handlePendingOrdersUpdate
      );
      window.removeEventListener(
        "petflow:pending-insights",
        handlePendingInsightsUpdate
      );
    };
  }, []);

  if (variant === "mobile") {
    return (
      <nav className="flex items-center gap-1.5 overflow-x-auto border-b border-[#E6D9C8] bg-[#FFFFFF] px-4 py-2 lg:hidden print:hidden">
        {items.map((item) => {
          const Icon = ICONS[item.iconKey];
          const isActive =
            item.href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname.startsWith(item.href);
          const badgeCount =
            item.iconKey === "messages" && item.badgeCount !== undefined
              ? liveUnreadMessages
              : item.iconKey === "orders" && item.badgeCount !== undefined
                ? livePendingOrders
                : item.iconKey === "intelligence" &&
                    item.badgeCount !== undefined
                  ? livePendingInsights
                  : item.badgeCount;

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
              <span>{item.label}</span>
              {badgeCount && badgeCount > 0 ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    isActive
                      ? "bg-white text-[#7C4A21]"
                      : "bg-[#7C4A21] text-white"
                  }`}
                >
                  {badgeCount}
                </span>
              ) : null}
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
        const badgeCount =
          item.iconKey === "messages" && item.badgeCount !== undefined
            ? liveUnreadMessages
            : item.iconKey === "orders" && item.badgeCount !== undefined
              ? livePendingOrders
              : item.iconKey === "intelligence" &&
                  item.badgeCount !== undefined
                ? livePendingInsights
                : item.badgeCount;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
              isActive
                ? "bg-[#7C4A21] text-white shadow-xs"
                : "text-[#5D4037] hover:bg-[#FAF6F0]"
            }`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {badgeCount && badgeCount > 0 ? (
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold leading-none ${
                  isActive
                    ? "bg-white text-[#7C4A21]"
                    : "bg-[#7C4A21] text-white"
                }`}
              >
                {badgeCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
