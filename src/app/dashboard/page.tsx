import Link from "next/link";
import {
  Building2,
  Cake,
  CalendarCheck,
  Dog,
  FileSignature,
  Hotel,
  Inbox,
  MessageSquare,
  Syringe,
  Wallet,
} from "lucide-react";
import { BirthdayGreetingButton } from "@/components/dashboard/birthday-greeting-button";
import { NescauProactiveCenter } from "@/components/dashboard/nescau-proactive-center";
import { getMonthlyBirthdays } from "@/lib/analytics";
import { requireAuthContext } from "@/lib/auth-context";
import { canManageOperationsAdmin } from "@/lib/permissions";
import {
  getTenantNescauFlags,
  resolveNescauAccess,
} from "@/lib/nescau-features";
import { getSaoPauloTodayDateString } from "@/lib/date";
import {
  formatCurrencyBRL,
  formatReferenceMonthLabel,
  getSaoPauloCurrentMonthString,
} from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function getMonthDateBoundsSP(referenceMonth: string) {
  const [yStr, mStr] = referenceMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: new Date(`${referenceMonth}-01T00:00:00.000-03:00`),
    end: new Date(
      `${referenceMonth}-${String(lastDay).padStart(2, "0")}T23:59:59.999-03:00`
    ),
  };
}

export default async function DashboardPage() {
  const ctx = await requireAuthContext();

  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
        <h2 className="text-lg font-semibold text-[#3E2723]">
          Nenhuma unidade configurada
        </h2>
        <p className="mt-1 text-sm text-[#6D4C41]">
          Cadastre um tenant e uma filial para iniciar a operação no PetFlow V2.
        </p>
      </div>
    );
  }

  const now = new Date();
  const today = getSaoPauloTodayDateString(now);
  const currentMonth = getSaoPauloCurrentMonthString(now);
  const { start, end } = getMonthDateBoundsSP(currentMonth);
  const expiringThreshold = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const canManage = canManageOperationsAdmin(ctx);
  const nescauFlags = await getTenantNescauFlags(ctx.tenantId);
  const canViewProactive = resolveNescauAccess(nescauFlags, ctx).canUseProactive;

  const [
    presentCount,
    dogsCount,
    hotelCount,
    pendingContractsCount,
    pendingAdaptationsCount,
    vaccineAlertsCount,
    paidLedgersAgg,
    paidExpensesAgg,
    paidPayrollAgg,
    unreadTutorMessagesCount,
    pendingHotelCount,
    pendingBathCount,
    monthlyBirthdaysRes,
  ] = await Promise.all([
    prisma.attendance.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: "PRESENT",
      },
    }),
    prisma.dog.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        isActive: true,
      },
    }),
    prisma.hotelReservation.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
      },
    }),
    prisma.contract.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: "PENDING_SIGNATURE",
      },
    }),
    prisma.attendance.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        modality: "ADAPTATION",
        adaptationReport: { not: null },
        adaptationApprovedAt: null,
      },
    }),
    prisma.vaccineRecord.count({
      where: {
        tenantId: ctx.tenantId,
        dog: {
          branchId: ctx.branchId,
          isActive: true,
        },
        expiresAt: { lte: expiringThreshold },
      },
    }),
    canManage
      ? prisma.ledgerEntry.aggregate({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            referenceMonth: currentMonth,
            status: "PAID",
          },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    canManage
      ? prisma.expenseEntry.aggregate({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PAID",
            expenseDate: { gte: start, lte: end },
          },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    canManage
      ? prisma.staffPayrollRecord.aggregate({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            referenceMonth: currentMonth,
            status: "PAID",
          },
          _sum: { netAmount: true },
        })
      : Promise.resolve({ _sum: { netAmount: null } }),
    canManage
      ? prisma.message.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            channel: "TUTOR_DIRECT",
            tutorId: { not: null },
            readByStaffAt: null,
            sender: { role: "TUTOR" },
          },
        })
      : Promise.resolve(0),
    canManage
      ? prisma.hotelReservation.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
        })
      : Promise.resolve(0),
    canManage
      ? prisma.bathAppointment.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "REQUESTED",
          },
        })
      : Promise.resolve(0),
    getMonthlyBirthdays(ctx.tenantId, ctx.branchId, undefined, now),
  ]);

  const pendingOrdersCount = pendingHotelCount + pendingBathCount;
  const pendingOrdersHref =
    pendingHotelCount === 0 && pendingBathCount > 0
      ? "/dashboard/pedidos?tab=banhos"
      : "/dashboard/pedidos?tab=hotel";

  const monthRevenue = Number(paidLedgersAgg._sum.amount ?? 0);
  const monthOutflows =
    Number(paidExpensesAgg._sum.amount ?? 0) +
    Number(paidPayrollAgg._sum.netAmount ?? 0);
  const monthNetBalance = monthRevenue - monthOutflows;

  const cards = [
    {
      label: "Cães presentes hoje",
      value: String(presentCount),
      sublabel: `${dogsCount} cães ativos na filial • ${today.split("-").reverse().join("/")}`,
      href: "/dashboard/presenca",
      icon: CalendarCheck,
    },
    {
      label: "Contratos pendentes de assinatura",
      value: String(pendingContractsCount),
      sublabel:
        pendingAdaptationsCount > 0
          ? `${pendingAdaptationsCount} adaptação(ões) aguardando aprovação`
          : "Documentos aguardando aceite no Portal",
      href: canManage ? "/dashboard/contratos" : "/dashboard/presenca",
      icon: FileSignature,
    },
    canManage
      ? {
          label: `Faturamento / Saldo (${formatReferenceMonthLabel(currentMonth)})`,
          value: formatCurrencyBRL(monthRevenue),
          sublabel: `Saldo líquido: ${formatCurrencyBRL(monthNetBalance)}`,
          href: "/dashboard/financeiro",
          icon: Wallet,
        }
      : {
          label: "Reservas de hotel ativas",
          value: String(hotelCount),
          sublabel: "Acompanhamento de estadias",
          href: "/dashboard/presenca",
          icon: Hotel,
        },
    {
      label: "Alertas de vacinas (30 dias)",
      value: String(vaccineAlertsCount),
      sublabel: "Vencidas ou vencendo nos próximos 30 dias",
      href: "/dashboard/caes",
      icon: Syringe,
    },
  ];

  return (
    <div className="space-y-6">
      {canManage && pendingOrdersCount > 0 ? (
        <Link
          href={pendingOrdersHref}
          className="inline-flex flex-wrap items-center gap-2 rounded-full border border-amber-300 bg-amber-50/90 px-4 py-2 text-xs font-semibold text-[#3E2723] shadow-2xs transition hover:border-[#7C4A21] hover:bg-[#FAF6F0]"
        >
          <Inbox className="h-3.5 w-3.5 text-[#7C4A21]" />
          <span>
            {pendingOrdersCount}{" "}
            {pendingOrdersCount === 1
              ? "pedido pendente de aprovação"
              : "pedidos pendentes de aprovação"}
            {pendingBathCount > 0 && pendingHotelCount > 0
              ? ` (${pendingHotelCount} hotel, ${pendingBathCount} banho)`
              : pendingBathCount > 0
                ? " (Banho)"
                : " (Hotel)"}
          </span>
          <span className="rounded-full bg-[#7C4A21] px-2.5 py-0.5 text-[11px] font-bold text-white">
            Ver em Pedidos
          </span>
        </Link>
      ) : null}

      {canManage && unreadTutorMessagesCount > 0 ? (
        <Link
          href="/dashboard/mensagens"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#7C4A21]/30 bg-[#FAF6F0] px-4 py-3 text-sm font-medium text-[#3E2723] shadow-2xs transition hover:border-[#7C4A21] hover:bg-[#EFE6DA]/60"
        >
          <span className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
              <MessageSquare className="h-4 w-4" />
            </span>
            <span>
              <strong>
                {unreadTutorMessagesCount}{" "}
                {unreadTutorMessagesCount === 1
                  ? "nova mensagem"
                  : "novas mensagens"}
              </strong>{" "}
              de tutores aguardando leitura na unidade.
            </span>
          </span>
          <span className="rounded-full bg-[#7C4A21] px-3 py-1 text-xs font-semibold text-white">
            Abrir Mensagens
          </span>
        </Link>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
              Filial ativa
            </p>
            <p className="text-base font-semibold text-[#3E2723]">
              {ctx.activeBranch?.name}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#FAF6F0] px-3 py-1 text-xs font-medium text-[#7C4A21]">
            Fechamento às {ctx.activeBranch?.closingTime}
          </span>
          <span className="rounded-full border border-[#E6D9C8] bg-white px-3 py-1 text-xs font-medium text-[#6D4C41]">
            <Dog className="mr-1 inline h-3.5 w-3.5 text-[#7C4A21]" />
            {hotelCount} reserva(s) de hotel ativa(s)
          </span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs transition hover:border-[#7C4A21]/50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[#6D4C41]">
                  {card.label}
                </span>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-semibold text-[#3E2723] sm:text-3xl">
                {card.value}
              </p>
              <p className="mt-1.5 text-xs text-[#6D4C41]">{card.sublabel}</p>
            </Link>
          );
        })}
      </div>

      {/* Central Proativa da nescAU */}
      {canViewProactive ? <NescauProactiveCenter compact /> : null}

      {/* Aniversariantes do Mês */}
      <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
              <Cake className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#3E2723]">
                Aniversariantes de{" "}
                {formatReferenceMonthLabel(currentMonth).split(" ")[0]}
              </h3>
              <p className="text-xs text-[#6D4C41]">
                {monthlyBirthdaysRes.dogs.length === 0
                  ? "Nenhum cão aniversariante cadastrado neste mês"
                  : `${monthlyBirthdaysRes.dogs.length} cão(ães) celebrando idade nova este mês`}
              </p>
            </div>
          </div>

          {canManage ? (
            <Link
              href="/dashboard/inteligencia"
              className="text-xs font-semibold text-[#7C4A21] hover:underline"
            >
              Ver todos em Inteligência →
            </Link>
          ) : null}
        </div>

        {monthlyBirthdaysRes.dogs.length > 0 ? (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {monthlyBirthdaysRes.dogs.slice(0, 6).map((bDog) => (
              <div
                key={bDog.dogId}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/50 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-[#3E2723]">
                      {bDog.dogName}
                    </span>
                    {bDog.isToday ? (
                      <span className="shrink-0 rounded-full bg-[#7C4A21] px-2 py-0.5 text-[10px] font-bold text-white">
                        É hoje!
                      </span>
                    ) : bDog.isUpcoming7Days && bDog.daysUntil > 0 ? (
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Em {bDog.daysUntil}d
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-[#6D4C41]">
                    Dia {String(bDog.dayOfMonth).padStart(2, "0")}/
                    {String(bDog.month).padStart(2, "0")} • {bDog.turningAge}{" "}
                    {bDog.turningAge === 1 ? "ano" : "anos"}
                  </p>
                </div>

                {canManage && bDog.tutorId ? (
                  <BirthdayGreetingButton
                    dogId={bDog.dogId}
                    dogName={bDog.dogName}
                    alreadyGreeted={bDog.alreadyGreetedThisYear}
                  />
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
