import Image from "next/image";
import Link from "next/link";
import {
  Dog,
  Headset,
  Home,
  LogOut,
  PawPrint,
  Sparkles,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth-actions";
import { exitSupportModeAction } from "@/app/actions/super-admin-actions";
import { BranchSelector } from "@/components/dashboard/branch-selector";
import { DashboardChrome } from "@/components/dashboard/dashboard-chrome";
import {
  DashboardNav,
  type DashboardNavItem,
} from "@/components/dashboard/dashboard-nav";
import { MedicationAndMealAlertMonitor } from "@/components/dashboard/medication-and-meal-alert-monitor";
import { NescauWidget } from "@/components/nescau/nescau-widget";
import type { AuthContext } from "@/lib/auth-context";
import {
  JOB_ROLE_LABELS,
  canAccessBaths,
  canAccessCareTabs,
  isBatherOnlyRole,
} from "@/lib/constants";
import { formatDisplayGreetingName } from "@/lib/format";
import {
  getTenantNescauFlags,
  resolveNescauAccess,
} from "@/lib/nescau-features";
import {
  canManageCadastral,
  canManageFinancialAndHR,
  canManageOperationsAdmin,
  canManageVaccines,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

interface DashboardShellProps {
  ctx: AuthContext;
  children: React.ReactNode;
}

export async function DashboardShell({ ctx, children }: DashboardShellProps) {
  const greetingName = formatDisplayGreetingName(ctx.name);
  const canOpsAdmin = canManageOperationsAdmin(ctx);
  const canFinHR = canManageFinancialAndHR(ctx);
  const canCare = canAccessCareTabs(ctx.role, ctx.jobRoles, ctx.isSuperAdmin);
  const canBaths = canAccessBaths(ctx.role, ctx.jobRoles, ctx.isSuperAdmin);
  const isBatherOnly = isBatherOnlyRole(
    ctx.role,
    ctx.jobRoles,
    ctx.isSuperAdmin
  );
  const canViewTutors = canManageCadastral(ctx);
  const canViewDogs = canManageVaccines(ctx);

  let pendingOrdersCount = 0;
  let unreadTutorMessagesCount = 0;
  let pendingInsightsCount = 0;
  const nescauFlags = ctx.tenantId
    ? await getTenantNescauFlags(ctx.tenantId)
    : null;
  const nescauAccess = nescauFlags
    ? resolveNescauAccess(nescauFlags, ctx)
    : null;

  if (canOpsAdmin && ctx.tenantId && ctx.branchId) {
    const now = new Date();
    const [
      pendingHotel,
      pendingBaths,
      pendingReplacements,
      pendingCoTutors,
      unreadMessages,
      pendingInsights,
    ] = await Promise.all([
        prisma.hotelReservation.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
        }),
        prisma.bathAppointment.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "REQUESTED",
          },
        }),
        prisma.replacementRequest.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
        }),
        prisma.coTutorRequest.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
        }),
        prisma.message.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            channel: "TUTOR_DIRECT",
            tutorId: { not: null },
            readByStaffAt: null,
            sender: { role: "TUTOR" },
          },
        }),
        nescauAccess?.canUseProactive
          ? prisma.nescauInsight.count({
              where: {
                tenantId: ctx.tenantId,
                branchId: ctx.branchId,
                status: "PENDING",
                OR: [{ expiresAt: null }, { expiresAt: { gte: now } }],
              },
            })
          : Promise.resolve(0),
      ]);
    pendingOrdersCount =
      pendingHotel + pendingBaths + pendingReplacements + pendingCoTutors;
    unreadTutorMessagesCount = unreadMessages;
    pendingInsightsCount = pendingInsights;
  }

  const navItems: DashboardNavItem[] = [
    ...(isBatherOnly
      ? []
      : [{ href: "/dashboard", label: "Visão Geral", iconKey: "overview" as const }]),
    ...(canOpsAdmin
      ? [
          {
            href: "/dashboard/inteligencia",
            label: "Inteligência",
            iconKey: "intelligence" as const,
            badgeCount: canFinHR ? pendingInsightsCount : undefined,
          },
        ]
      : []),
    { href: "/dashboard/presenca", label: "Presença", iconKey: "presence" },
    ...(isBatherOnly
      ? []
      : [
          {
            href: "/dashboard/checkin",
            label: "Check-in (Entrada)",
            iconKey: "checkin" as const,
          },
          {
            href: "/dashboard/checkout",
            label: "Check-out (Saída)",
            iconKey: "checkout" as const,
          },
        ]),
    ...(canCare
      ? [
          {
            href: "/dashboard/diario",
            label: "Diário do Cão",
            iconKey: "diary" as const,
          },
          {
            href: "/dashboard/alimentacao",
            label: "Alimentação",
            iconKey: "feeding" as const,
          },
          {
            href: "/dashboard/medicacao",
            label: "Medicação",
            iconKey: "medication" as const,
          },
        ]
      : []),
    ...(canBaths
      ? [
          {
            href: "/dashboard/banhos",
            label: "Agenda de Banhos",
            iconKey: "baths" as const,
          },
        ]
      : []),
    ...(canOpsAdmin
      ? [
          {
            href: "/dashboard/pedidos",
            label: "Pedidos",
            iconKey: "orders" as const,
            badgeCount: pendingOrdersCount,
          },
        ]
      : []),
    { href: "/dashboard/tv", label: "Modo TV (Pátio)", iconKey: "tv" },
    ...(canViewTutors
      ? [
          {
            href: "/dashboard/tutores",
            label: "Tutores",
            iconKey: "tutors" as const,
          },
        ]
      : []),
    ...(canViewDogs
      ? [
          {
            href: "/dashboard/caes",
            label: "Cães & Vacinas",
            iconKey: "dogs" as const,
          },
        ]
      : []),
    ...(canOpsAdmin
      ? [
          {
            href: "/dashboard/contratos",
            label: "Contratos",
            iconKey: "contracts" as const,
          },
        ]
      : []),
    ...(canFinHR
      ? [
          {
            href: "/dashboard/financeiro",
            label: "Financeiro",
            iconKey: "finance" as const,
          },
        ]
      : []),
    ...(canOpsAdmin
      ? [
          {
            href: "/dashboard/loja",
            label: "Loja / Vendas",
            iconKey: "store" as const,
          },
        ]
      : []),
    ...(canFinHR
      ? [
          {
            href: "/dashboard/rh",
            label: "RH & Folha",
            iconKey: "hr" as const,
          },
        ]
      : []),
    ...(canOpsAdmin
      ? [
          {
            href: "/dashboard/mensagens",
            label: "Mensagens",
            iconKey: "messages" as const,
            badgeCount: unreadTutorMessagesCount,
          },
        ]
      : []),
    ...(ctx.role !== "TUTOR"
      ? [
          {
            href: "/dashboard/recados",
            label: "Recados da Gestão",
            iconKey: "notes" as const,
          },
          {
            href: "/dashboard/holerites",
            label: "Meus Holerites",
            iconKey: "payslips" as const,
          },
        ]
      : []),
    ...(canFinHR
      ? [
          {
            href: "/dashboard/nescau",
            label: "Treinamento (nescAU)",
            iconKey: "nescau" as const,
          },
          {
            href: "/dashboard/equipe",
            label: "Equipe & Filiais",
            iconKey: "team" as const,
          },
          {
            href: "/dashboard/configuracoes",
            label: "Configurações",
            iconKey: "settings" as const,
          },
        ]
      : []),
  ];

  const readableJobRoles = ctx.jobRoles
    .map((jr) => JOB_ROLE_LABELS[jr] ?? jr)
    .join(" / ");

  const supportBanner =
    ctx.isSupportMode && ctx.tenant ? (
      <div className="sticky top-0 z-30 border-b border-[#5D3718] bg-[#3E2723] px-4 py-2.5 text-white shadow-sm print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
            <Headset className="h-4 w-4 shrink-0 text-[#F3D5B5]" />
            <span>
              MODO SUPORTE ATIVO — Visualizando: {ctx.tenant.name}
              {!ctx.tenant.isActive ? " (Suspensa)" : ""}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <BranchSelector
              branches={ctx.allowedBranches}
              activeBranchId={ctx.branchId}
            />
            <form action={exitSupportModeAction}>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-[#FAF6F0] px-3.5 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#EFE6DA]"
              >
                Sair do Modo Suporte
              </button>
            </form>
          </div>
        </div>
      </div>
    ) : null;

  const sidebar = (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E6D9C8] bg-[#FFFFFF] lg:flex print:hidden">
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
            {ctx.tenant?.name || "PetFlow"}
          </p>
          <p className="truncate text-xs text-[#6D4C41]">PetFlow V2</p>
        </div>
      </div>

      <DashboardNav items={navItems} variant="sidebar" />

      <div className="border-t border-[#EFE6DA] p-4">
        <div className="mb-3 rounded-xl bg-[#FAF6F0] p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#7C4A21]">
            <Sparkles className="h-3.5 w-3.5" />
            nescAU
          </div>
          <p className="mt-1 text-xs text-[#6D4C41]">
            Assistente virtual PetFlow pronta para apoiar a rotina da unidade.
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
  );

  const header = (
    <header className="sticky top-0 z-10 border-b border-[#E6D9C8] bg-[#FFFFFF]/95 backdrop-blur-xs print:hidden">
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
              {readableJobRoles ? (
                <>
                  <span>•</span>
                  <span>{readableJobRoles}</span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {ctx.isAlsoTutor ? (
            <Link
              href="/tutor"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA] sm:text-sm"
            >
              <Dog className="h-4 w-4" />
              Meus Cães (Portal Tutor)
            </Link>
          ) : null}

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
  );

  const mobileNav = <DashboardNav items={navItems} variant="mobile" />;

  const alertMonitor =
    ctx.tenantId &&
    ctx.branchId &&
    ctx.role !== "TUTOR" &&
    (canCare || canOpsAdmin || canBaths) ? (
      <MedicationAndMealAlertMonitor branchId={ctx.branchId} />
    ) : null;

  const nescauWidget =
    ctx.tenantId && ctx.role !== "TUTOR" && nescauAccess?.isStaff ? (
      <NescauWidget
        contextMode="dashboard"
        tenantName={ctx.tenant?.name ?? "PetFlow"}
        isSuperAdmin={ctx.isSuperAdmin}
        canSeeExecutiveChips={nescauAccess.canUseFinancial}
        canUseBasicFaq={nescauAccess.canUseBasicFaq}
        canUseOperations={nescauAccess.canUseOperations}
        canUseFinancial={nescauAccess.canUseFinancial}
        canSeeDiagnostics={
          ctx.isSuperAdmin ||
          ctx.role === "SUPER_ADMIN" ||
          ctx.role === "TENANT_ADMIN"
        }
      />
    ) : null;

  return (
    <DashboardChrome
      supportBanner={supportBanner}
      sidebar={sidebar}
      header={header}
      mobileNav={mobileNav}
      alertMonitor={alertMonitor}
      nescauWidget={nescauWidget}
    >
      {children}
    </DashboardChrome>
  );
}
