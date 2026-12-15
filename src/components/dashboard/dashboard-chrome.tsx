"use client";

import { usePathname } from "next/navigation";

interface DashboardChromeProps {
  supportBanner: React.ReactNode;
  sidebar: React.ReactNode;
  header: React.ReactNode;
  mobileNav: React.ReactNode;
  alertMonitor: React.ReactNode;
  nescauWidget?: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardChrome({
  supportBanner,
  sidebar,
  header,
  mobileNav,
  alertMonitor,
  nescauWidget,
  children,
}: DashboardChromeProps) {
  const pathname = usePathname();
  const isTvMode = pathname?.startsWith("/dashboard/tv");

  if (isTvMode) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#3E2723] print:bg-white">
      {supportBanner}
      <div className="flex min-w-0 flex-1">
        {sidebar}
        <div className="flex min-w-0 flex-1 flex-col">
          {header}
          {mobileNav}
          <main className="flex-1 p-5 lg:p-8 print:p-0">{children}</main>
        </div>
      </div>
      {alertMonitor}
      {nescauWidget}
    </div>
  );
}
