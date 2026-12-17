import { redirect } from "next/navigation";
import {
  OrdersClient,
  type BathRequestItem,
  type CoTutorOrderItem,
  type HotelOccupancyRange,
  type HotelOrderItem,
  type HotelTutorOption,
  type NewBathDogOption,
  type ReplacementOrderItem,
} from "@/components/orders/orders-client";
import { requireAuthContext } from "@/lib/auth-context";
import { getSaoPauloTodayDateString, getWeekdayFromDateString } from "@/lib/date";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PedidosPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; newReservation?: string }>;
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
  const todaySP = getSaoPauloTodayDateString();
  const [
    branch,
    rawHotels,
    rawBaths,
    rawReplacements,
    rawCoTutorRequests,
    activeDogs,
    presentAttendances,
    rawHotelTutors,
  ] = await Promise.all([
      prisma.branch.findFirst({
        where: { id: ctx.branchId, tenantId: ctx.tenantId },
        select: {
          maxDaycareCapacity: true,
          maxHotelCapacity: true,
          defaultHotelDailyRate: true,
          hotelExtraHourRate: true,
          hotelExtraHourToleranceMinutes: true,
        },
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
          contracts: {
            where: { status: { not: "CANCELED" } },
            select: { id: true, status: true },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
        orderBy: [{ checkInDate: "desc" }],
        take: 100,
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
      prisma.coTutorRequest.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          status: "PENDING",
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          relationship: true,
          dogIdsJson: true,
          cpfMasked: true,
          cpfConsentAt: true,
          tutorNote: true,
          createdAt: true,
          requestedByTutor: {
            select: { id: true, name: true, phone: true },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.dog.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          breed: true,
          size: true,
          fixedWeekdays: true,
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
      prisma.tutor.findMany({
        where: {
          tenantId: ctx.tenantId,
          OR: [
            { branchId: ctx.branchId },
            { isStaffOrPartnerBenefit: true },
            {
              dogLinks: {
                some: {
                  dog: { tenantId: ctx.tenantId, branchId: ctx.branchId, isActive: true },
                },
              },
            },
          ],
        },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          phone: true,
          exemptFromServiceFees: true,
          dogLinks: {
            where: {
              dog: {
                tenantId: ctx.tenantId,
                branchId: ctx.branchId,
                isActive: true,
              },
            },
            include: {
              dog: {
                select: { id: true, name: true, breed: true },
              },
            },
          },
        },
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

  const hotelReservations: HotelOrderItem[] = rawHotels.map((r) => ({
    id: r.id,
    dogId: r.dog.id,
    dogName: r.dog.name,
    dogBreed: r.dog.breed,
    tutorName: r.tutor.name,
    tutorPhone: r.tutor.phone,
    exemptFromServiceFees: r.tutor.exemptFromServiceFees,
    checkInDate: r.checkInDate.toISOString(),
    checkOutDate: r.checkOutDate.toISOString(),
    expectedCheckInTime: r.expectedCheckInTime,
    expectedCheckOutTime: r.expectedCheckOutTime,
    estimatedDays: r.estimatedDays,
    estimatedExtraHours: r.estimatedExtraHours,
    dailyRate: Number(r.dailyRate),
    extraHourRate: r.extraHourRate,
    dailyCapApplied: r.dailyCapApplied,
    status: r.status,
    notes: r.notes,
    contract: r.contracts[0]
      ? { id: r.contracts[0].id, status: r.contracts[0].status }
      : null,
  }));

  const hotelTutorOptions: HotelTutorOption[] = rawHotelTutors
    .filter((t) => t.dogLinks.length > 0)
    .map((t) => ({
      id: t.id,
      name: t.name,
      phone: t.phone,
      exemptFromServiceFees: t.exemptFromServiceFees,
      dogs: t.dogLinks.map((l) => l.dog),
    }));

  const activeHotelRanges: HotelOccupancyRange[] = rawHotels
    .filter((r) => ["PENDING", "CONFIRMED", "CHECKED_IN"].includes(r.status))
    .map((r) => ({
      dogId: r.dog.id,
      checkInDate: r.checkInDate.toISOString(),
      checkOutDate: r.checkOutDate.toISOString(),
    }));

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

  const dogNameById = new Map(activeDogs.map((d) => [d.id, d.name]));
  const coTutorRequests: CoTutorOrderItem[] = rawCoTutorRequests.map((r) => {
    const ids = Array.isArray(r.dogIdsJson)
      ? r.dogIdsJson.filter((v): v is string => typeof v === "string")
      : [];
    return {
      id: r.id,
      fullName: r.fullName,
      email: r.email,
      phone: r.phone,
      relationship: r.relationship ?? "Autorizado(a)",
      dogNames: ids.map((id) => dogNameById.get(id) ?? "Cão"),
      tutorName: r.requestedByTutor.name,
      tutorPhone: r.requestedByTutor.phone,
      cpfMasked: r.cpfMasked,
      cpfConsentAt: r.cpfConsentAt ? r.cpfConsentAt.toISOString() : null,
      tutorNote: r.tutorNote,
      createdAt: r.createdAt.toISOString(),
    };
  });

  const pendingHotelCount = rawHotels.filter(
    (r) => r.status === "PENDING"
  ).length;
  const initialTab: "hotel" | "banhos" | "reposicoes" | "cotutores" =
    sp.tab === "cotutores"
      ? "cotutores"
      : sp.tab === "reposicoes"
        ? "reposicoes"
        : sp.tab === "banhos"
          ? "banhos"
          : sp.tab === "hotel"
            ? "hotel"
            : pendingHotelCount === 0 &&
                rawBaths.length === 0 &&
                replacementRequests.length === 0 &&
                coTutorRequests.length > 0
              ? "cotutores"
              : pendingHotelCount === 0 &&
                  rawBaths.length === 0 &&
                  replacementRequests.length > 0
                ? "reposicoes"
                : pendingHotelCount === 0 && rawBaths.length > 0
                  ? "banhos"
                  : "hotel";

  const presentDogIds = new Set(presentAttendances.map((a) => a.dogId));
  const bathDogOptions: NewBathDogOption[] = activeDogs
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

  return (
    <OrdersClient
      initialTab={initialTab}
      initialOpenNewHotelModal={sp.newReservation === "1"}
      hotelReservations={hotelReservations}
      bathRequests={bathRequests}
      replacementRequests={replacementRequests}
      coTutorRequests={coTutorRequests}
      hotelTutorOptions={hotelTutorOptions}
      activeHotelRanges={activeHotelRanges}
      bathDogOptions={bathDogOptions}
      canManageOrders={canManageOperationsAdmin(ctx)}
      defaultHotelDailyRate={Number(branch?.defaultHotelDailyRate ?? 140)}
      hotelExtraHourRate={branch?.hotelExtraHourRate ?? 25}
      hotelExtraHourToleranceMinutes={branch?.hotelExtraHourToleranceMinutes ?? 15}
      maxHotelCapacity={branch?.maxHotelCapacity ?? 15}
    />
  );
}
