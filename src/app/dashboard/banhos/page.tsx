import { redirect } from "next/navigation";
import {
  BathsClient,
  type BathAppointmentItem,
  type BathDogOption,
} from "@/components/baths/baths-client";
import { requireAuthContext } from "@/lib/auth-context";
import { canAccessBaths } from "@/lib/constants";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { getSaoPauloTodayDateString } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function BanhosPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!canAccessBaths(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    redirect("/dashboard");
  }

  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6">
        <p className="text-sm text-[#6D4C41]">
          Selecione uma filial ativa para visualizar a Agenda de Banhos.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const todaySP = getSaoPauloTodayDateString();
  const selectedDate =
    sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todaySP;

  const [rawDogs, presentAttendances, rawAppointments, upcomingRaw, pendingRequestsCount] =
    await Promise.all([
      prisma.dog.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          isActive: true,
        },
        include: {
          tutorLinks: {
            include: {
              tutor: {
                select: { name: true, exemptFromServiceFees: true },
              },
            },
            orderBy: [{ isPrimary: "desc" }],
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.attendance.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          date: todaySP,
          status: "PRESENT",
        },
        select: { dogId: true },
      }),
      prisma.bathAppointment.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          scheduledDate: selectedDate,
          status: { not: "REQUESTED" },
        },
        include: {
          dog: {
            select: { id: true, name: true, breed: true, photoUrl: true },
          },
          tutor: {
            select: { name: true, exemptFromServiceFees: true },
          },
        },
        orderBy: [{ scheduledTime: "asc" }, { id: "asc" }],
      }),
      prisma.bathAppointment.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          scheduledDate: { gt: todaySP },
          status: { in: ["SCHEDULED", "CALLED_TO_TV", "IN_PROGRESS"] },
        },
        select: { scheduledDate: true },
        orderBy: [{ scheduledDate: "asc" }],
      }),
      prisma.bathAppointment.count({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          status: "REQUESTED",
        },
      }),
    ]);

  const presentDogIds = new Set(presentAttendances.map((a) => a.dogId));

  const upcomingCountMap = new Map<string, number>();
  for (const row of upcomingRaw) {
    upcomingCountMap.set(
      row.scheduledDate,
      (upcomingCountMap.get(row.scheduledDate) ?? 0) + 1
    );
  }
  const upcomingDates = Array.from(upcomingCountMap.entries()).map(
    ([date, count]) => ({ date, count })
  );

  const dogs: BathDogOption[] = rawDogs
    .filter((d) => d.tutorLinks.length > 0)
    .map((d) => ({
      id: d.id,
      name: d.name,
      breed: d.breed,
      size: d.size,
      tutorName: d.tutorLinks[0].tutor.name,
      exemptFromServiceFees: d.tutorLinks[0].tutor.exemptFromServiceFees,
      isPresentToday: presentDogIds.has(d.id),
    }));

  const appointments: BathAppointmentItem[] = rawAppointments.map((a) => ({
    id: a.id,
    dogId: a.dog.id,
    dogName: a.dog.name,
    dogBreed: a.dog.breed,
    dogPhotoUrl: a.dog.photoUrl,
    tutorName: a.tutor.name,
    exemptFromServiceFees: a.tutor.exemptFromServiceFees,
    scheduledDate: a.scheduledDate,
    scheduledTime: a.scheduledTime,
    serviceType: a.serviceType,
    coatDetails: a.coatDetails,
    price: Number(a.price),
    status: a.status,
    calledToTvAt: a.calledToTvAt ? a.calledToTvAt.toISOString() : null,
    startedAt: a.startedAt ? a.startedAt.toISOString() : null,
    completedAt: a.completedAt ? a.completedAt.toISOString() : null,
  }));

  return (
    <BathsClient
      selectedDate={selectedDate}
      todayDate={todaySP}
      upcomingDates={upcomingDates}
      dogs={dogs}
      appointments={appointments}
      pendingRequestsCount={pendingRequestsCount}
      canManageOrders={canManageOperationsAdmin(ctx)}
    />
  );
}
