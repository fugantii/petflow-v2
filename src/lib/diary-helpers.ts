import { getSaoPauloDayBounds, toSaoPauloDateString } from "@/lib/date";
import type { MealSlotKey } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export interface DiaryMealFields {
  date: string;
  breakfastEnabled: boolean;
  lunchEnabled: boolean;
  dinnerEnabled: boolean;
  breakfastStatus: string | null;
  breakfastFilledAt: Date | string | null;
  lunchStatus: string | null;
  lunchFilledAt: Date | string | null;
  dinnerStatus: string | null;
  dinnerFilledAt: Date | string | null;
  stoolStatus: string | null;
  behaviors: string[];
}

export function getEffectiveMealStatusForToday(
  att: DiaryMealFields,
  meal: MealSlotKey,
  todaySP: string
): string | null {
  const status =
    meal === "breakfast"
      ? att.breakfastStatus
      : meal === "lunch"
        ? att.lunchStatus
        : att.dinnerStatus;

  if (!status) return null;

  // Se o registro é de hoje, o status pertence a hoje
  if (att.date === todaySP) {
    return status;
  }

  // Para hospedagens de hotel de dias anteriores, valida se foi preenchido hoje
  const filledAt =
    meal === "breakfast"
      ? att.breakfastFilledAt
      : meal === "lunch"
        ? att.lunchFilledAt
        : att.dinnerFilledAt;

  if (!filledAt) return null;
  return toSaoPauloDateString(filledAt) === todaySP ? status : null;
}

export function isDiaryCompleteForToday(
  att: DiaryMealFields,
  todaySP: string
): boolean {
  const bOk =
    !att.breakfastEnabled ||
    Boolean(getEffectiveMealStatusForToday(att, "breakfast", todaySP));
  const lOk =
    !att.lunchEnabled ||
    Boolean(getEffectiveMealStatusForToday(att, "lunch", todaySP));
  const dOk =
    !att.dinnerEnabled ||
    Boolean(getEffectiveMealStatusForToday(att, "dinner", todaySP));

  const hasAnyMeal =
    att.breakfastEnabled || att.lunchEnabled || att.dinnerEnabled;
  const stoolOk = Boolean(att.stoolStatus);

  if (hasAnyMeal) {
    return bOk && lOk && dOk && stoolOk;
  }
  return stoolOk || att.behaviors.length > 0;
}

export async function getPresentAttendancesForToday(
  tenantId: string,
  branchId: string,
  todaySP: string
) {
  return prisma.attendance.findMany({
    where: {
      tenantId,
      branchId,
      status: "PRESENT",
      OR: [{ date: todaySP }, { modality: "HOTEL", date: { lt: todaySP } }],
    },
    include: {
      dog: {
        include: {
          tutorLinks: {
            include: {
              tutor: { select: { name: true, phone: true } },
            },
            orderBy: [{ isPrimary: "desc" }],
          },
        },
      },
    },
    orderBy: [{ checkInAt: "asc" }, { id: "asc" }],
  });
}

export async function getCheckedOutAttendancesForToday(
  tenantId: string,
  branchId: string,
  todaySP: string
) {
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(todaySP);
  return prisma.attendance.findMany({
    where: {
      tenantId,
      branchId,
      status: "CHECKED_OUT",
      OR: [
        { date: todaySP },
        { checkOutAt: { gte: startOfDay, lte: endOfDay } },
      ],
    },
    include: {
      dog: {
        include: {
          tutorLinks: {
            include: {
              tutor: { select: { name: true, phone: true } },
            },
            orderBy: [{ isPrimary: "desc" }],
          },
        },
      },
    },
    orderBy: [{ checkOutAt: "desc" }, { id: "desc" }],
  });
}
