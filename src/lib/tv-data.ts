import {
  ATTENDANCE_MODALITY_LABELS,
  MEDICATION_FORM_LABELS,
} from "@/lib/constants";
import { getSaoPauloDayBounds, getSaoPauloTodayDateString } from "@/lib/date";
import {
  getEffectiveMealStatusForToday,
  getPresentAttendancesForToday,
} from "@/lib/diary-helpers";
import { prisma } from "@/lib/prisma";

export interface TvPickupNoticeItem {
  id: string;
  tutorId: string;
  tutorName: string;
  tutorPhone: string;
  dogs: {
    id: string;
    name: string;
    breed: string;
    presentAttendanceId: string | null;
  }[];
  estimatedTime: string | null;
  arrivedAtGate: boolean;
  arrivedAtGateAt: string | null;
  viaGps: boolean;
  arrivedSource: string | null;
  createdAt: string;
}

export interface TvBathCallItem {
  id: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  dogPhotoUrl: string | null;
  tutorName: string;
  serviceType: string;
  scheduledTime: string;
  calledToTvAt: string | null;
}

export interface TvPresentDogItem {
  attendanceId: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  dogPhotoUrl: string | null;
  tutorName: string;
  modality: string;
  modalityLabel: string;
  isHotel: boolean;
  date: string;
  checkInAt: string | null;
  isBirthdayToday?: boolean;
  turningAge?: number | null;
}

export interface TvPendingDoseItem {
  id: string;
  dogId: string;
  dogName: string;
  medicationName: string;
  dosage: string;
  formLabel: string;
  scheduledTime: string;
  scheduledDateTime: string;
  isOverdue: boolean;
  overdueMinutes: number;
}

export interface TvMealScheduleItem {
  key: "breakfast" | "lunch" | "dinner";
  label: string;
  time: string;
  enabledCount: number;
  pendingCount: number;
}

export interface TvStatusPayload {
  generatedAt: string;
  todaySP: string;
  tenantName: string;
  tenantLogoUrl: string | null;
  branchId: string;
  branchName: string;
  closingTime: string;
  counts: {
    totalPresent: number;
    hotelPresent: number;
    daycarePresent: number;
  };
  pickupNotices: TvPickupNoticeItem[];
  bathCalls: TvBathCallItem[];
  presentHotelDogs: TvPresentDogItem[];
  presentDaycareDogs: TvPresentDogItem[];
  pendingDoses: TvPendingDoseItem[];
  mealSchedules: TvMealScheduleItem[];
  todayBirthdayDogs: {
    dogId: string;
    dogName: string;
    turningAge: number;
  }[];
}

export async function getTvStatusData(
  tenantId: string,
  branchId: string
): Promise<TvStatusPayload | null> {
  const now = new Date();
  const todaySP = getSaoPauloTodayDateString(now);
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(todaySP);

  const [
    tenant,
    branch,
    rawPickupNotices,
    rawBathCalls,
    presentAttendances,
    rawPendingDoses,
  ] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, logoUrl: true },
    }),
    prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      select: {
        id: true,
        name: true,
        closingTime: true,
        breakfastTime: true,
        lunchTime: true,
        dinnerTime: true,
      },
    }),
    prisma.pickupNotice.findMany({
      where: {
        tenantId,
        branchId,
        dismissedAt: null,
        createdAt: { gte: startOfDay, lte: endOfDay },
      },
      include: {
        tutor: { select: { id: true, name: true, phone: true } },
      },
      orderBy: [
        { arrivedAtGate: "desc" },
        { arrivedAtGateAt: "desc" },
        { createdAt: "desc" },
      ],
    }),
    prisma.bathAppointment.findMany({
      where: {
        tenantId,
        branchId,
        status: "CALLED_TO_TV",
      },
      include: {
        dog: {
          select: { id: true, name: true, breed: true, photoUrl: true },
        },
        tutor: { select: { name: true } },
      },
      orderBy: [{ calledToTvAt: "asc" }, { scheduledTime: "asc" }],
    }),
    getPresentAttendancesForToday(tenantId, branchId, todaySP),
    prisma.stayMedicationDoseLog.findMany({
      where: {
        tenantId,
        branchId,
        scheduledDate: todaySP,
        administeredAt: null,
        attendance: { status: "PRESENT" },
      },
      include: {
        dog: { select: { id: true, name: true } },
        medicationItem: {
          select: {
            medicationName: true,
            dosage: true,
            formType: true,
          },
        },
      },
      orderBy: [{ scheduledDateTime: "asc" }],
    }),
  ]);

  if (!tenant || !branch) {
    return null;
  }

  const presentByDogId = new Map<string, string>();
  for (const att of presentAttendances) {
    if (!presentByDogId.has(att.dogId)) {
      presentByDogId.set(att.dogId, att.id);
    }
  }

  const noticeDogIds = Array.from(
    new Set(rawPickupNotices.flatMap((n) => n.dogIds))
  );
  const noticeDogs =
    noticeDogIds.length > 0
      ? await prisma.dog.findMany({
          where: {
            tenantId,
            branchId,
            id: { in: noticeDogIds },
          },
          select: { id: true, name: true, breed: true },
        })
      : [];
  const noticeDogMap = new Map(noticeDogs.map((d) => [d.id, d]));

  const pickupNotices: TvPickupNoticeItem[] = rawPickupNotices.map((n) => ({
    id: n.id,
    tutorId: n.tutorId,
    tutorName: n.tutor.name,
    tutorPhone: n.tutor.phone,
    dogs: n.dogIds
      .map((id) => noticeDogMap.get(id))
      .filter((d): d is NonNullable<typeof d> => Boolean(d))
      .map((d) => ({
        id: d.id,
        name: d.name,
        breed: d.breed,
        presentAttendanceId: presentByDogId.get(d.id) ?? null,
      })),
    estimatedTime: n.estimatedTime,
    arrivedAtGate: n.arrivedAtGate,
    arrivedAtGateAt: n.arrivedAtGateAt
      ? n.arrivedAtGateAt.toISOString()
      : null,
    viaGps: n.viaGps,
    arrivedSource: n.arrivedSource ?? null,
    createdAt: n.createdAt.toISOString(),
  }));

  const bathCalls: TvBathCallItem[] = rawBathCalls.map((b) => ({
    id: b.id,
    dogId: b.dog.id,
    dogName: b.dog.name,
    dogBreed: b.dog.breed,
    dogPhotoUrl: b.dog.photoUrl,
    tutorName: b.tutor.name,
    serviceType: b.serviceType,
    scheduledTime: b.scheduledTime,
    calledToTvAt: b.calledToTvAt ? b.calledToTvAt.toISOString() : null,
  }));

  const [, currentMonthStr, currentDayStr] = todaySP.split("-");
  const currentYearNum = Number(todaySP.slice(0, 4));
  const currentMonthNum = Number(currentMonthStr);
  const currentDayNum = Number(currentDayStr);

  const presentDogs: TvPresentDogItem[] = presentAttendances.map((att) => {
    const isHotel = att.modality === "HOTEL";
    let isBirthdayToday = false;
    let turningAge: number | null = null;
    if (att.dog.birthDate) {
      const bFormatted = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(att.dog.birthDate);
      const [bY, bM, bD] = bFormatted.split("-").map(Number);
      if (bM === currentMonthNum && bD === currentDayNum) {
        isBirthdayToday = true;
        turningAge = Math.max(0, currentYearNum - bY);
      }
    }

    return {
      attendanceId: att.id,
      dogId: att.dogId,
      dogName: att.dog.name,
      dogBreed: att.dog.breed,
      dogPhotoUrl: att.dog.photoUrl,
      tutorName: att.dog.tutorLinks[0]?.tutor?.name ?? "Não informado",
      modality: att.modality,
      modalityLabel: ATTENDANCE_MODALITY_LABELS[att.modality] ?? att.modality,
      isHotel,
      date: att.date,
      checkInAt: att.checkInAt ? att.checkInAt.toISOString() : null,
      isBirthdayToday,
      turningAge,
    };
  });

  const todayBirthdayDogs = presentDogs
    .filter((d) => d.isBirthdayToday)
    .map((d) => ({
      dogId: d.dogId,
      dogName: d.dogName,
      turningAge: d.turningAge ?? 0,
    }));

  const presentHotelDogs = presentDogs.filter((d) => d.isHotel);
  const presentDaycareDogs = presentDogs.filter((d) => !d.isHotel);

  const pendingDoses: TvPendingDoseItem[] = rawPendingDoses.map((dose) => {
    const diffMs = now.getTime() - dose.scheduledDateTime.getTime();
    const isOverdue = diffMs > 0;
    return {
      id: dose.id,
      dogId: dose.dog.id,
      dogName: dose.dog.name,
      medicationName: dose.medicationItem.medicationName,
      dosage: dose.medicationItem.dosage,
      formLabel:
        MEDICATION_FORM_LABELS[dose.medicationItem.formType] ??
        dose.medicationItem.formType,
      scheduledTime: dose.scheduledTime,
      scheduledDateTime: dose.scheduledDateTime.toISOString(),
      isOverdue,
      overdueMinutes: isOverdue ? Math.floor(diffMs / 60_000) : 0,
    };
  });

  const countMeal = (meal: "breakfast" | "lunch" | "dinner") => {
    let enabledCount = 0;
    let pendingCount = 0;
    for (const att of presentAttendances) {
      const enabled =
        meal === "breakfast"
          ? att.breakfastEnabled
          : meal === "lunch"
            ? att.lunchEnabled
            : att.dinnerEnabled;
      if (!enabled) continue;
      enabledCount += 1;
      if (!getEffectiveMealStatusForToday(att, meal, todaySP)) {
        pendingCount += 1;
      }
    }
    return { enabledCount, pendingCount };
  };

  const breakfastCounts = countMeal("breakfast");
  const lunchCounts = countMeal("lunch");
  const dinnerCounts = countMeal("dinner");

  const mealSchedules: TvMealScheduleItem[] = [
    {
      key: "breakfast",
      label: "Café da Manhã",
      time: branch.breakfastTime,
      ...breakfastCounts,
    },
    {
      key: "lunch",
      label: "Almoço",
      time: branch.lunchTime,
      ...lunchCounts,
    },
    {
      key: "dinner",
      label: "Jantar",
      time: branch.dinnerTime,
      ...dinnerCounts,
    },
  ];

  return {
    generatedAt: now.toISOString(),
    todaySP,
    tenantName: tenant.name,
    tenantLogoUrl: tenant.logoUrl,
    branchId: branch.id,
    branchName: branch.name,
    closingTime: branch.closingTime,
    counts: {
      totalPresent: presentDogs.length,
      hotelPresent: presentHotelDogs.length,
      daycarePresent: presentDaycareDogs.length,
    },
    pickupNotices,
    bathCalls,
    presentHotelDogs,
    presentDaycareDogs,
    pendingDoses,
    mealSchedules,
    todayBirthdayDogs,
  };
}
