import { redirect } from "next/navigation";
import {
  FeedingClient,
  type FeedingDogItem,
} from "@/components/attendance/feeding-client";
import { requireAuthContext } from "@/lib/auth-context";
import { canAccessCareTabs, type MealSlotKey } from "@/lib/constants";
import {
  formatTimeSP,
  getSaoPauloCurrentTimeString,
  getSaoPauloTodayDateString,
  normalizeTimeHHMM,
} from "@/lib/date";
import {
  getCheckedOutAttendancesForToday,
  getEffectiveMealStatusForToday,
  getPresentAttendancesForToday,
} from "@/lib/diary-helpers";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function timeToMinutes(hhmm: string): number {
  const normalized = normalizeTimeHHMM(hhmm) ?? "12:00";
  const [h, m] = normalized.split(":").map(Number);
  return h * 60 + m;
}

function resolveClosestMeal(
  currentTimeSP: string,
  mealTimes: { breakfast: string; lunch: string; dinner: string }
): MealSlotKey {
  const nowMinutes = timeToMinutes(currentTimeSP);
  const candidates: { key: MealSlotKey; diff: number }[] = [
    {
      key: "breakfast",
      diff: Math.abs(nowMinutes - timeToMinutes(mealTimes.breakfast)),
    },
    {
      key: "lunch",
      diff: Math.abs(nowMinutes - timeToMinutes(mealTimes.lunch)),
    },
    {
      key: "dinner",
      diff: Math.abs(nowMinutes - timeToMinutes(mealTimes.dinner)),
    },
  ];
  candidates.sort((a, b) => a.diff - b.diff);
  return candidates[0].key;
}

export default async function AlimentacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ refeicao?: string }>;
}) {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!canAccessCareTabs(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    redirect("/dashboard");
  }
  if (!ctx.tenantId || !ctx.branchId) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6">
        <p className="text-sm text-[#6D4C41]">
          Selecione uma filial ativa para gerenciar a alimentação.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const todaySP = getSaoPauloTodayDateString();
  const currentTimeSP = getSaoPauloCurrentTimeString();

  const [branch, presentRows, checkedOutRows] = await Promise.all([
    prisma.branch.findFirst({
      where: { id: ctx.branchId, tenantId: ctx.tenantId },
      select: {
        name: true,
        breakfastTime: true,
        lunchTime: true,
        dinnerTime: true,
      },
    }),
    getPresentAttendancesForToday(ctx.tenantId, ctx.branchId, todaySP),
    getCheckedOutAttendancesForToday(ctx.tenantId, ctx.branchId, todaySP),
  ]);

  const mealTimes = {
    breakfast: branch?.breakfastTime ?? "08:30",
    lunch: branch?.lunchTime ?? "12:00",
    dinner: branch?.dinnerTime ?? "18:00",
  };

  const requestedMeal =
    sp.refeicao === "breakfast" ||
    sp.refeicao === "lunch" ||
    sp.refeicao === "dinner"
      ? sp.refeicao
      : resolveClosestMeal(currentTimeSP, mealTimes);

  const rows = [...presentRows, ...checkedOutRows];
  const dogs: FeedingDogItem[] = rows.map((row) => ({
    attendanceId: row.id,
    dogId: row.dogId,
    dogName: row.dog.name,
    dogBreed: row.dog.breed,
    dogPhotoUrl: row.dog.photoUrl,
    feedingInstructions: row.dog.feedingInstructions,
    allergies: row.dog.allergies,
    tutorName: row.dog.tutorLinks[0]?.tutor.name ?? "",
    modality: row.modality,
    attendanceStatus: row.status === "CHECKED_OUT" ? "CHECKED_OUT" : "PRESENT",
    checkOutTime: row.checkOutAt ? formatTimeSP(row.checkOutAt) : null,
    breakfastEnabled: row.breakfastEnabled,
    lunchEnabled: row.lunchEnabled,
    dinnerEnabled: row.dinnerEnabled,
    breakfastStatus: getEffectiveMealStatusForToday(row, "breakfast", todaySP),
    lunchStatus: getEffectiveMealStatusForToday(row, "lunch", todaySP),
    dinnerStatus: getEffectiveMealStatusForToday(row, "dinner", todaySP),
  }));

  return (
    <FeedingClient
      dogs={dogs}
      branchName={branch?.name ?? ctx.activeBranch?.name ?? "Unidade"}
      mealTimes={mealTimes}
      initialMeal={requestedMeal}
    />
  );
}
