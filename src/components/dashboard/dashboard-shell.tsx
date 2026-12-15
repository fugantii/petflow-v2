import Image from "next/image";
import Link from "next/link";
import {
  CalendarCheck,
  Dog,
  Home,
  Hotel,
  LayoutDashboard,
  LogOut,
  PawPrint,
  ShowerHead,
  Sparkles,
  Users,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth-actions";
import { BranchSelector } from "@/components/dashboard/branch-selector";
import type { AuthContext } from "@/lib/auth-context";
import { formatDisplayGreetingName } from "@/lib/format";

interface DashboardShellProps {
  ctx: AuthContext;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Visão Geral", icon: LayoutDashboard },
  { href: "/dashboard", label: "Presença Diária", icon: CalendarCheck, soon: true },
  { href: "/dashboard", label: "Cães & Tutores", icon: Dog, soon: true },
  { href: "/dashboard", label: "Hotel", icon: Hotel, soon: true },
  { href: "/dashboard", label: "Banho & Tosa", icon: ShowerHead, soon: true },
  { href: "/dashboard", label: "Equipe", icon: Users, soon: true },
];

export function DashboardShell({ ctx, children }: DashboardShellProps) {
  const greetingName = formatDisplayGreetingName(ctx.name);

  return (
    <div className="flex min-h-screen bg-[#FAF6F0] text-[#3E2723]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E6D9C8] bg-[#FFFFFF] lg:flex">
        <div className="flex h-20 items-center gap-3 border-b border-[#EFE6DA] px-5">
          {ctx.tenant?.logoUrl ? (
            <Image
              src={ctx.tenant.logoUrl}
              alt={ctx.tenant.name}
              width={120}
              height={48}
              unoptimized
              className="h-12 w-auto max-w-[120px] object-contain"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
              <PawPrint className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#3E2723]">
              {ctx.tenant?.name || "PetFlow Admin"}
            </p>
            <p className="truncate text-xs text-[#6D4C41]">PetFlow V2</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  item.soon
                    ? "text-[#8D6E63] hover:bg-[#FAF6F0]"
                    : "bg-[#7C4A21] text-white shadow-xs"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.soon ? (
                  <span className="rounded-md bg-[#F3ECE2] px-1.5 py-0.5 text-[10px] font-semibold text-[#7C4A21]">
                    Em breve
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#EFE6DA] p-4">
          <div className="mb-3 rounded-xl bg-[#FAF6F0] p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#7C4A21]">
              <Sparkles className="h-3.5 w-3.5" />
              nescAU
            </div>
            <p className="mt-1 text-xs text-[#6D4C41]">
              Assistente virtual PetFlow pronta para os próximos módulos.
            </p>
          </div>

          <form action={logoutAction}>
            <button
              type="submit"
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm font-medium text-[#3E2723] transition hover:bg-[#FAF6F0]"
            >
              <LogOut className="h-4 w-4 text-[#7C4A21]" />
              Sair
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 border-b border-[#E6D9C8] bg-[#FFFFFF]/95 backdrop-blur-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21] lg:hidden">
                <Home className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-[#3E2723] sm:text-xl">
                  Olá, {greetingName}
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#6D4C41]">
                  <span>{ctx.role}</span>
                  {ctx.jobRoles.length > 0 ? (
                    <>
                      <span>•</span>
                      <span>{ctx.jobRoles.join(" / ")}</span>
                    </>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <BranchSelector
                branches={ctx.allowedBranches}
                activeBranchId={ctx.branchId}
              />
              <form action={logoutAction} className="lg:hidden">
                <button
                  type="submit"
                  aria-label="Sair"
                  className="rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] p-2 text-[#3E2723] hover:bg-[#EFE6DA]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
