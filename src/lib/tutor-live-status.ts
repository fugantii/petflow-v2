import { getSaoPauloDayBounds, getSaoPauloTodayDateString } from "@/lib/date";
import { getEffectiveMealStatusForToday } from "@/lib/diary-helpers";
import { prisma } from "@/lib/prisma";

export type DogTodayPresenceStatus = "HOTEL" | "DAYCARE" | "CHECKED_OUT" | "HOME";

export interface LiveDogStatusItem {
  id: string;
  todayStatus: DogTodayPresenceStatus;
  checkedOutAt: string | null;
  todayDiaryStatus: string | null;
}

export interface LivePickupNoticeItem {
  id: string;
  dogIds: string[];
  dogNames: string[];
  estimatedTime: string | null;
  arrivedAtGate: boolean;
  arrivedAtGateAt: string | null;
  viaGps: boolean;
  createdAt: string;
}

export interface AttendanceRowForTutorStatus {
  id: string;
  dogId: string;
  date: string;
  modality: string;
  status: string;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  breakfastEnabled: boolean;
  lunchEnabled: boolean;
  dinnerEnabled: boolean;
  breakfastStatus: string | null;
  breakfastFilledAt: Date | null;
  lunchStatus: string | null;
  lunchFilledAt: Date | null;
  dinnerStatus: string | null;
  dinnerFilledAt: Date | null;
  stoolStatus: string | null;
  behaviors: string[];
  diaryNotes: string | null;
  photoOfDayUrl: string | null;
}

/**
 * Resolve o status estrito de presença do cão no portal do tutor:
 * - Só está presente agora se status === "PRESENT" E checkOutAt === null
 *   (para creche/modalidade != HOTEL, exige date === todaySP).
 * - Se já teve checkOutAt != null ou status === "CHECKED_OUT" hoje, retorna CHECKED_OUT + checkedOutAt.
 */
export function resolveDogTodayStatus(
  attendance: Pick<
    AttendanceRowForTutorStatus,
    "status" | "modality" | "date" | "checkOutAt"
  > | null | undefined,
  todaySP: string
): { todayStatus: DogTodayPresenceStatus; checkedOutAt: string | null } {
  if (!attendance) {
    return { todayStatus: "HOME", checkedOutAt: null };
  }

  const isPresentNow =
    attendance.status === "PRESENT" &&
    attendance.checkOutAt === null &&
    (attendance.modality === "HOTEL"
      ? attendance.date <= todaySP
      : attendance.date === todaySP);

  if (isPresentNow) {
    return {
      todayStatus: attendance.modality === "HOTEL" ? "HOTEL" : "DAYCARE",
      checkedOutAt: null,
    };
  }

  if (
    attendance.status === "CHECKED_OUT" ||
    attendance.checkOutAt !== null
  ) {
    return {
      todayStatus: "CHECKED_OUT",
      checkedOutAt: attendance.checkOutAt
        ? attendance.checkOutAt.toISOString()
        : null,
    };
  }

  return { todayStatus: "HOME", checkedOutAt: null };
}

export function buildTodayDiaryPayload(
  todayDiary: AttendanceRowForTutorStatus | undefined,
  todaySP: string
) {
  if (!todayDiary) return null;

  const meals = [
    todayDiary.breakfastEnabled
      ? {
          label: "Café da Manhã",
          status: getEffectiveMealStatusForToday(todayDiary, "breakfast", todaySP),
        }
      : null,
    todayDiary.lunchEnabled
      ? {
          label: "Almoço",
          status: getEffectiveMealStatusForToday(todayDiary, "lunch", todaySP),
        }
      : null,
    todayDiary.dinnerEnabled
      ? {
          label: "Jantar",
          status: getEffectiveMealStatusForToday(todayDiary, "dinner", todaySP),
        }
      : null,
  ].filter((item): item is { label: string; status: string | null } =>
    Boolean(item)
  );

  return {
    status: todayDiary.status,
    meals,
    stoolStatus: todayDiary.stoolStatus,
    behaviors: todayDiary.behaviors,
    diaryNotes: todayDiary.diaryNotes,
    photoOfDayUrl: todayDiary.photoOfDayUrl,
  };
}

export async function getTutorLiveStatusSnapshot(params: {
  tenantId: string;
  userId: string;
}) {
  const now = new Date();
  const todaySP = getSaoPauloTodayDateString(now);
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(todaySP);

  const [directTutor, coTutorLinks] = await Promise.all([
    prisma.tutor.findFirst({
      where: { tenantId: params.tenantId, userId: params.userId },
      select: { id: true },
    }),
    prisma.coTutor.findMany({
      where: { tenantId: params.tenantId, userId: params.userId },
      select: { tutorId: true },
    }),
  ]);

  const tutorIds = Array.from(
    new Set([
      ...(directTutor ? [directTutor.id] : []),
      ...coTutorLinks.map((c) => c.tutorId),
    ])
  );

  if (tutorIds.length === 0) {
    return {
      todaySP,
      dogs: [] as LiveDogStatusItem[],
      activePickupNotices: [] as LivePickupNoticeItem[],
      hasActivePresenceOrNotice: false,
    };
  }

  const dogLinks = await prisma.dogTutorLink.findMany({
    where: {
      tenantId: params.tenantId,
      tutorId: { in: tutorIds },
      dog: { isActive: true },
    },
    select: {
      dog: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  const dogNameById = new Map<string, string>();
  for (const link of dogLinks) {
    dogNameById.set(link.dog.id, link.dog.name);
  }
  const dogIds = Array.from(dogNameById.keys());

  const [attendanceRows, rawPickupNotices] = await Promise.all([
    dogIds.length > 0
      ? prisma.attendance.findMany({
          where: {
            tenantId: params.tenantId,
            dogId: { in: dogIds },
            OR: [
              {
                date: todaySP,
                status: { in: ["PRESENT", "CHECKED_OUT"] },
              },
              {
                modality: "HOTEL",
                status: "PRESENT",
                checkOutAt: null,
                date: { lt: todaySP },
              },
              {
                checkOutAt: { gte: startOfDay, lte: endOfDay },
              },
            ],
          },
          select: {
            id: true,
            dogId: true,
            date: true,
            modality: true,
            status: true,
            checkInAt: true,
            checkOutAt: true,
          },
          orderBy: [{ checkInAt: "desc" }, { id: "desc" }],
        })
      : Promise.resolve([]),
    prisma.pickupNotice.findMany({
      where: {
        tenantId: params.tenantId,
        tutorId: { in: tutorIds },
        dismissedAt: null,
        createdAt: { gte: startOfDay, lte: endOfDay },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const latestByDogId = new Map<string, (typeof attendanceRows)[number]>();
  for (const row of attendanceRows) {
    if (!latestByDogId.has(row.dogId)) {
      latestByDogId.set(row.dogId, row);
    }
  }

  const dogs: LiveDogStatusItem[] = dogIds.map((id) => {
    const att = latestByDogId.get(id);
    const resolved = resolveDogTodayStatus(
      att
        ? {
            status: att.status,
            modality: att.modality,
            date: att.date,
            checkOutAt: att.checkOutAt,
          }
        : null,
      todaySP
    );
    return {
      id,
      todayStatus: resolved.todayStatus,
      checkedOutAt: resolved.checkedOutAt,
      todayDiaryStatus: att?.status ?? null,
    };
  });

  const activePickupNotices: LivePickupNoticeItem[] = rawPickupNotices.map(
    (n) => ({
      id: n.id,
      dogIds: n.dogIds,
      dogNames: n.dogIds.map((id) => dogNameById.get(id) ?? "Cão"),
      estimatedTime: n.estimatedTime,
      arrivedAtGate: n.arrivedAtGate,
      arrivedAtGateAt: n.arrivedAtGateAt
        ? n.arrivedAtGateAt.toISOString()
        : null,
      viaGps: n.viaGps,
      createdAt: n.createdAt.toISOString(),
    })
  );

  const hasActivePresenceOrNotice =
    dogs.some((d) => d.todayStatus === "DAYCARE" || d.todayStatus === "HOTEL") ||
    activePickupNotices.length > 0;

  return {
    todaySP,
    dogs,
    activePickupNotices,
    hasActivePresenceOrNotice,
  };
}
