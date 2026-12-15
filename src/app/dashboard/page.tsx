import { Building2, CalendarCheck, Dog, Hotel, Users } from "lucide-react";
import { requireAuthContext } from "@/lib/auth-context";
import { getSaoPauloTodayDateString } from "@/lib/date";
import { prisma } from "@/lib/prisma";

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

  const today = getSaoPauloTodayDateString();

  const [dogsCount, tutorsCount, attendanceCount, hotelCount] = await Promise.all([
    prisma.dog.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        isActive: true,
      },
    }),
    prisma.tutor.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
      },
    }),
    prisma.attendance.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        date: today,
      },
    }),
    prisma.hotelReservation.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
      },
    }),
  ]);

  const cards = [
    {
      label: "Cães ativos na filial",
      value: dogsCount,
      icon: Dog,
    },
    {
      label: "Tutores cadastrados",
      value: tutorsCount,
      icon: Users,
    },
    {
      label: "Presenças registradas hoje",
      value: attendanceCount,
      icon: CalendarCheck,
    },
    {
      label: "Reservas de hotel ativas",
      value: hotelCount,
      icon: Hotel,
    },
  ];

  return (
    <div className="space-y-6">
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
        <span className="rounded-full bg-[#FAF6F0] px-3 py-1 text-xs font-medium text-[#7C4A21]">
          Fechamento às {ctx.activeBranch?.closingTime}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#6D4C41]">
                  {card.label}
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-semibold text-[#3E2723]">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
