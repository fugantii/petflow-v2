import { redirect } from "next/navigation";
import {
  OrdersClient,
  type BathRequestItem,
  type HotelOrderItem,
  type ReplacementOrderItem,
} from "@/components/orders/orders-client";
import { requireAuthContext } from "@/lib/auth-context";
import { getWeekdayFromDateString } from "@/lib/date";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PedidosPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!canManageOperationsAdmin(ctx)) {
    redirect("/dashboard");
  }

  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6">
        <p className="text-sm text-[#6D4C41]">
          Selecione uma filial ativa para visualizar os pedidos.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const [branch, rawHotels, rawBaths, rawReplacements, activeDogs] =
    await Promise.all([
      prisma.branch.findFirst({
        where: { id: ctx.branchId, tenantId: ctx.tenantId },
        select: { maxDaycareCapacity: true },
      }),
      prisma.hotelReservation.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN", "COMPLETED"] },
        },
        include: {
          dog: { select: { id: true, name: true, breed: true } },
          tutor: {
            select: { name: true, phone: true, exemptFromServiceFees: true },
          },
        },
        orderBy: [{ checkInDate: "desc" }],
        take: 60,
      }),
      prisma.bathAppointment.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          status: "REQUESTED",
        },
        include: {
          dog: { select: { id: true, name: true, breed: true } },
          tutor: {
            select: { name: true, phone: true, exemptFromServiceFees: true },
          },
        },
        orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
      }),
      prisma.replacementRequest.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          status: "PENDING",
        },
        include: {
          dog: { select: { id: true, name: true, breed: true } },
          tutor: { select: { name: true, phone: true } },
          credit: {
            select: {
              reason: true,
              sourceAttendance: { select: { date: true, absenceReason: true } },
            },
          },
        },
        orderBy: [{ requestedDate: "asc" }, { createdAt: "asc" }],
      }),
      prisma.dog.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          isActive: true,
        },
        select: { id: true, fixedWeekdays: true },
      }),
    ]);

  const maxDaycareCapacity = branch?.maxDaycareCapacity ?? 30;
  const requestedDates = Array.from(
    new Set(rawReplacements.map((r) => r.requestedDate))
  );
  const dateAttendances =
    requestedDates.length > 0
      ? await prisma.attendance.findMany({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            date: { in: requestedDates },
            status: { in: ["EXPECTED", "PRESENT"] },
            modality: { not: "HOTEL" },
          },
          select: { date: true, dogId: true },
        })
      : [];

  const occupancyByDate = new Map<string, number>();
  for (const d of requestedDates) {
    const wd = getWeekdayFromDateString(d);
    const dogSet = new Set<string>();
    for (const dog of activeDogs) {
      if (dog.fixedWeekdays.includes(wd)) {
        dogSet.add(dog.id);
      }
    }
    for (const att of dateAttendances) {
      if (att.date === d) {
        dogSet.add(att.dogId);
      }
    }
    occupancyByDate.set(d, dogSet.size);
  }

  // Ordena PENDING primeiro no Hotel
  const statusOrder: Record<string, number> = {
    PENDING: 0,
    CONFIRMED: 1,
    CHECKED_IN: 2,
    COMPLETED: 3,
  };
  rawHotels.sort(
    (a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9)
  );

  const hotelReservations: HotelOrderItem[] = rawHotels.map((r) => {
    const diffDays = Math.max(
      1,
      Math.ceil(
        (r.checkOutDate.getTime() - r.checkInDate.getTime()) /
          (1000 * 60 * 60 * 24)
      )
    );
    return {
      id: r.id,
      dogId: r.dog.id,
      dogName: r.dog.name,
      dogBreed: r.dog.breed,
      tutorName: r.tutor.name,
      tutorPhone: r.tutor.phone,
      exemptFromServiceFees: r.tutor.exemptFromServiceFees,
      checkInDate: r.checkInDate.toISOString(),
      checkOutDate: r.checkOutDate.toISOString(),
      nightsCount: diffDays,
      dailyRate: Number(r.dailyRate),
      status: r.status,
      notes: r.notes,
    };
  });

  const bathRequests: BathRequestItem[] = rawBaths.map((b) => ({
    id: b.id,
    dogId: b.dog.id,
    dogName: b.dog.name,
    dogBreed: b.dog.breed,
    tutorName: b.tutor.name,
    tutorPhone: b.tutor.phone,
    exemptFromServiceFees: b.tutor.exemptFromServiceFees,
    scheduledDate: b.scheduledDate,
    scheduledTime: b.scheduledTime,
    serviceType: b.serviceType,
    coatDetails: b.coatDetails,
    price: Number(b.price),
  }));

  const replacementRequests: ReplacementOrderItem[] = rawReplacements.map(
    (r) => ({
      id: r.id,
      dogId: r.dog.id,
      dogName: r.dog.name,
      dogBreed: r.dog.breed,
      tutorName: r.tutor.name,
      tutorPhone: r.tutor.phone,
      requestedDate: r.requestedDate,
      tutorNote: r.tutorNote,
      sourceAbsenceDate: r.credit.sourceAttendance.date,
      sourceAbsenceReason:
        r.credit.sourceAttendance.absenceReason ?? r.credit.reason ?? null,
      predictedDaycareCount: occupancyByDate.get(r.requestedDate) ?? 0,
      maxDaycareCapacity,
    })
  );

  const pendingHotelCount = rawHotels.filter(
    (r) => r.status === "PENDING"
  ).length;
  const initialTab: "hotel" | "banhos" | "reposicoes" =
    sp.tab === "reposicoes"
      ? "reposicoes"
      : sp.tab === "banhos"
        ? "banhos"
        : sp.tab === "hotel"
          ? "hotel"
          : pendingHotelCount === 0 &&
              rawBaths.length === 0 &&
              replacementRequests.length > 0
            ? "reposicoes"
            : pendingHotelCount === 0 && rawBaths.length > 0
              ? "banhos"
              : "hotel";

  return (
    <OrdersClient
      initialTab={initialTab}
      hotelReservations={hotelReservations}
      bathRequests={bathRequests}
      replacementRequests={replacementRequests}
    />
  );
}
