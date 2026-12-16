import { redirect } from "next/navigation";
import {
  DiaryClient,
  type DiaryDogEntry,
} from "@/components/attendance/diary-client";
import { requireAuthContext } from "@/lib/auth-context";
import { canAccessCareTabs } from "@/lib/constants";
import {
  formatDateBR,
  formatTimeSP,
  getSaoPauloTodayDateString,
} from "@/lib/date";
import {
  getCheckedOutAttendancesForToday,
  getEffectiveMealStatusForToday,
  getPresentAttendancesForToday,
} from "@/lib/diary-helpers";

export const dynamic = "force-dynamic";

export default async function DiarioPage() {
  const ctx = await requireAuthContext();
  if (ctx.role === "TUTOR") {
    redirect("/tutor");
  }
  if (!canAccessCareTabs(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    redirect("/dashboard");
  }
  if (!ctx.tenantId || !ctx.branchId || !ctx.activeBranch) {
    return (
      <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6">
        <p className="text-sm text-[#6D4C41]">
          Selecione uma filial ativa para visualizar o Diário do Cão.
        </p>
      </div>
    );
  }

  const todaySP = getSaoPauloTodayDateString();
  const [presentRows, checkedOutRows] = await Promise.all([
    getPresentAttendancesForToday(ctx.tenantId, ctx.branchId, todaySP),
    getCheckedOutAttendancesForToday(ctx.tenantId, ctx.branchId, todaySP),
  ]);
  const rows = [...presentRows, ...checkedOutRows];

  const entries: DiaryDogEntry[] = rows.map((row) => ({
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
    date: row.date,
    breakfastEnabled: row.breakfastEnabled,
    lunchEnabled: row.lunchEnabled,
    dinnerEnabled: row.dinnerEnabled,
    breakfastStatus: getEffectiveMealStatusForToday(row, "breakfast", todaySP),
    lunchStatus: getEffectiveMealStatusForToday(row, "lunch", todaySP),
    dinnerStatus: getEffectiveMealStatusForToday(row, "dinner", todaySP),
    stoolStatus: row.stoolStatus,
    behaviors: row.behaviors,
    diaryNotes: row.diaryNotes,
    photoOfDayUrl: row.photoOfDayUrl,
  }));

  return (
    <DiaryClient
      entries={entries}
      branchName={ctx.activeBranch.name}
      todayFormatted={formatDateBR(todaySP)}
    />
  );
}
