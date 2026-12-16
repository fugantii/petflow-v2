import { redirect } from "next/navigation";
import {
  PresenceClient,
  type PeriodDaySummary,
  type PresenceItem,
  type PresencePickupNoticeItem,
} from "@/components/attendance/presence-client";
import { requireAuthContext } from "@/lib/auth-context";
import { canManageOperationsAdmin } from "@/lib/permissions";
import {
  getMonthDateRange,
  getSaoPauloDayBounds,
  getSaoPauloTodayDateString,
  getWeekDateRange,
  getWeekdayFromDateString,
  toSaoPauloDateString,
} from "@/lib/date";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PresencePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; view?: string }>;
}) {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6">
        <p className="text-sm text-[#6D4C41]">
          Selecione uma filial ativa para visualizar a presença do dia.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const todaySP = getSaoPauloTodayDateString();
  const selectedDate =
    sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todaySP;
  const activeView: "daily" | "weekly" | "monthly" =
    sp.view === "weekly" || sp.view === "monthly" ? sp.view : "daily";

  const weekday = getWeekdayFromDateString(selectedDate);
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(selectedDate);

  const { startOfDay: todayStart, endOfDay: todayEnd } =
    getSaoPauloDayBounds(todaySP);

  const attendanceSelect = {
    id: true,
    dogId: true,
    modality: true,
    status: true,
    date: true,
    checkInAt: true,
    checkOutAt: true,
    belongings: true,
    checkoutBelongingsConfirmed: true,
    absenceJustified: true,
    absenceReason: true,
    replacementGranted: true,
    replacementCredit: {
      select: { status: true },
    },
    dog: {
      select: {
        name: true,
        breed: true,
        photoUrl: true,
        tutorLinks: {
          select: {
            tutor: { select: { name: true, phone: true } },
          },
          orderBy: [{ isPrimary: "desc" as const }],
        },
      },
    },
    _count: {
      select: { medicationItems: true },
    },
  };

  const [
    branch,
    dateAttendances,
    carryOverHotelAttendances,
    activeDogs,
    dayReservations,
    rawPickupNotices,
  ] = await Promise.all([
    prisma.branch.findFirst({
      where: { id: ctx.branchId, tenantId: ctx.tenantId },
      select: {
        maxDaycareCapacity: true,
        maxHotelCapacity: true,
      },
    }),
    prisma.attendance.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        date: selectedDate,
      },
      select: attendanceSelect,
      orderBy: [{ checkInAt: "desc" }, { id: "desc" }],
    }),
    selectedDate <= todaySP
      ? prisma.attendance.findMany({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            modality: "HOTEL",
            status: "PRESENT",
            date: { lt: selectedDate },
          },
          select: attendanceSelect,
          orderBy: [{ checkInAt: "desc" }, { id: "desc" }],
        })
      : Promise.resolve([]),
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
        photoUrl: true,
        fixedWeekdays: true,
        tutorLinks: {
          select: {
            tutor: { select: { name: true, phone: true } },
          },
          orderBy: [{ isPrimary: "desc" }],
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.hotelReservation.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
        checkInDate: { lte: endOfDay },
        checkOutDate: { gte: startOfDay },
      },
      select: { dogId: true },
    }),
    prisma.pickupNotice.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        dismissedAt: null,
        createdAt: { gte: todayStart, lte: todayEnd },
      },
      select: {
        id: true,
        estimatedTime: true,
        arrivedAtGate: true,
        arrivedAtGateAt: true,
        viaGps: true,
        arrivedSource: true,
        createdAt: true,
        dogIds: true,
        tutor: { select: { name: true, phone: true } },
      },
      orderBy: [
        { arrivedAtGate: "desc" },
        { arrivedAtGateAt: "desc" },
        { createdAt: "desc" },
      ],
    }),
  ]);

  const maxDaycareCapacity = branch?.maxDaycareCapacity ?? 30;
  const maxHotelCapacity = branch?.maxHotelCapacity ?? 15;

  const dailyItems: PresenceItem[] = [];
  const handledDogIds = new Set<string>();

  for (const att of dateAttendances) {
    handledDogIds.add(att.dogId);
    const primaryTutor = att.dog.tutorLinks[0]?.tutor;
    dailyItems.push({
      key: att.id,
      attendanceId: att.id,
      dogId: att.dogId,
      dogName: att.dog.name,
      dogBreed: att.dog.breed,
      dogPhotoUrl: att.dog.photoUrl,
      tutorName: primaryTutor?.name ?? "",
      tutorPhone: primaryTutor?.phone ?? "",
      modality: att.modality,
      status: att.status,
      date: att.date,
      checkInAt: att.checkInAt ? att.checkInAt.toISOString() : null,
      checkOutAt: att.checkOutAt ? att.checkOutAt.toISOString() : null,
      medicationCount: att._count.medicationItems,
      belongingsCount: att.belongings.length,
      checkoutBelongingsConfirmed: att.checkoutBelongingsConfirmed,
      absenceJustified: att.absenceJustified,
      absenceReason: att.absenceReason,
      replacementGranted: att.replacementGranted,
      replacementCreditStatus: att.replacementCredit?.status ?? null,
    });
  }

  for (const att of carryOverHotelAttendances) {
    if (handledDogIds.has(att.dogId)) continue;
    handledDogIds.add(att.dogId);
    const primaryTutor = att.dog.tutorLinks[0]?.tutor;
    dailyItems.push({
      key: `carry-${att.id}`,
      attendanceId: att.id,
      dogId: att.dogId,
      dogName: att.dog.name,
      dogBreed: att.dog.breed,
      dogPhotoUrl: att.dog.photoUrl,
      tutorName: primaryTutor?.name ?? "",
      tutorPhone: primaryTutor?.phone ?? "",
      modality: att.modality,
      status: att.status,
      date: att.date,
      checkInAt: att.checkInAt ? att.checkInAt.toISOString() : null,
      checkOutAt: null,
      medicationCount: att._count.medicationItems,
      belongingsCount: att.belongings.length,
      checkoutBelongingsConfirmed: att.checkoutBelongingsConfirmed,
      isCarryOverHotel: true,
    });
  }

  const reservedDogIds = new Set(dayReservations.map((r) => r.dogId));
  for (const dog of activeDogs) {
    if (handledDogIds.has(dog.id)) continue;
    const isReservedHotel = reservedDogIds.has(dog.id);
    const isFixedDaycare = dog.fixedWeekdays.includes(weekday);
    if (!isReservedHotel && !isFixedDaycare) continue;

    const primaryTutor = dog.tutorLinks[0]?.tutor;
    dailyItems.push({
      key: `expected-${dog.id}`,
      attendanceId: null,
      dogId: dog.id,
      dogName: dog.name,
      dogBreed: dog.breed,
      dogPhotoUrl: dog.photoUrl,
      tutorName: primaryTutor?.name ?? "",
      tutorPhone: primaryTutor?.phone ?? "",
      modality: isReservedHotel ? "HOTEL" : "DAYCARE",
      status: "EXPECTED",
      date: selectedDate,
      checkInAt: null,
      checkOutAt: null,
      medicationCount: 0,
      belongingsCount: 0,
      checkoutBelongingsConfirmed: false,
    });
  }

  // Resumo Semanal ou Mensal quando selecionado
  let periodSummaries: PeriodDaySummary[] = [];
  if (activeView !== "daily") {
    const dates =
      activeView === "weekly"
        ? getWeekDateRange(selectedDate)
        : getMonthDateRange(selectedDate);
    const rangeStart = getSaoPauloDayBounds(dates[0]).startOfDay;
    const rangeEnd = getSaoPauloDayBounds(dates[dates.length - 1]).endOfDay;

    const [periodAttendances, periodReservations] = await Promise.all([
      prisma.attendance.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          date: { in: dates },
          status: { in: ["PRESENT", "CHECKED_OUT", "EXPECTED"] },
        },
        select: {
          date: true,
          dogId: true,
          modality: true,
        },
      }),
      prisma.hotelReservation.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
          checkInDate: { lte: rangeEnd },
          checkOutDate: { gte: rangeStart },
        },
        select: {
          dogId: true,
          checkInDate: true,
          checkOutDate: true,
        },
      }),
    ]);

    periodSummaries = dates.map((d) => {
      const wd = getWeekdayFromDateString(d);
      const hotelDogs = new Set<string>();
      const daycareDogs = new Set<string>();

      for (const att of periodAttendances) {
        if (att.date !== d) continue;
        if (att.modality === "HOTEL") {
          hotelDogs.add(att.dogId);
        } else {
          daycareDogs.add(att.dogId);
        }
      }

      for (const res of periodReservations) {
        const start = toSaoPauloDateString(res.checkInDate);
        const end = toSaoPauloDateString(res.checkOutDate);
        if (d >= start && d <= end) {
          hotelDogs.add(res.dogId);
        }
      }

      for (const dog of activeDogs) {
        if (dog.fixedWeekdays.includes(wd) && !hotelDogs.has(dog.id)) {
          daycareDogs.add(dog.id);
        }
      }

      return {
        date: d,
        hotelCount: hotelDogs.size,
        daycareCount: daycareDogs.size,
      };
    });
  }

  const activeDogMap = new Map(activeDogs.map((d) => [d.id, d]));
  const presentAttendanceByDogId = new Map<string, string>();
  for (const item of dailyItems) {
    if (
      item.status === "PRESENT" &&
      item.checkInAt !== null &&
      item.attendanceId
    ) {
      presentAttendanceByDogId.set(item.dogId, item.attendanceId);
    }
  }

  const activePickupNotices: PresencePickupNoticeItem[] = rawPickupNotices.map(
    (n) => ({
      id: n.id,
      tutorName: n.tutor.name,
      tutorPhone: n.tutor.phone,
      estimatedTime: n.estimatedTime,
      arrivedAtGate: n.arrivedAtGate,
      arrivedAtGateAt: n.arrivedAtGateAt
        ? n.arrivedAtGateAt.toISOString()
        : null,
      viaGps: n.viaGps,
      arrivedSource: n.arrivedSource ?? null,
      createdAt: n.createdAt.toISOString(),
      dogs: n.dogIds
        .map((id) => activeDogMap.get(id))
        .filter((d): d is NonNullable<typeof d> => Boolean(d))
        .map((d) => ({
          id: d.id,
          name: d.name,
          presentAttendanceId: presentAttendanceByDogId.get(d.id) ?? null,
        })),
    })
  );

  return (
    <PresenceClient
      selectedDate={selectedDate}
      activeView={activeView}
      maxDaycareCapacity={maxDaycareCapacity}
      maxHotelCapacity={maxHotelCapacity}
      dailyItems={dailyItems}
      periodSummaries={periodSummaries}
      activePickupNotices={activePickupNotices}
      canManageOpsAdmin={canManageOperationsAdmin(ctx)}
    />
  );
}
