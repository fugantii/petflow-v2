import { redirect } from "next/navigation";
import {
  TeamBranchClient,
  type BranchItem,
  type TeamMemberItem,
} from "@/components/dashboard/team-branch-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { canManageFinancialAndHR, canResetUserPasswords } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function EquipePage() {
  const ctx = await requireScopedAuthContext();

  if (!canManageFinancialAndHR(ctx)) {
    redirect("/dashboard");
  }

  const [rawMembers, rawBranches] = await Promise.all([
    prisma.user.findMany({
      where: {
        tenantId: ctx.tenantId,
        role: { notIn: ["SUPER_ADMIN", "TUTOR"] },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        jobRoles: true,
        allowedBranchIds: true,
        isAlsoTutor: true,
        exemptFromServiceFees: true,
        isActive: true,
      },
    }),
    prisma.branch.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { name: "asc" },
    }),
  ]);

  const members: TeamMemberItem[] = rawMembers.map((m) => ({
    ...m,
  }));

  const branches: BranchItem[] = rawBranches.map((b) => ({
    id: b.id,
    name: b.name,
    address: b.address,
    phone: b.phone,
    latitude: b.latitude,
    longitude: b.longitude,
    geofenceRadiusMeters: b.geofenceRadiusMeters,
    closingTime: b.closingTime,
    lateFeeToleranceMinutes: b.lateFeeToleranceMinutes,
    lateFeePerBlock: Number(b.lateFeePerBlock),
    defaultHotelDailyRate: Number(b.defaultHotelDailyRate),
    hotelExtraHourRate: b.hotelExtraHourRate,
    hotelExtraHourToleranceMinutes: b.hotelExtraHourToleranceMinutes,
    breakfastTime: b.breakfastTime,
    lunchTime: b.lunchTime,
    dinnerTime: b.dinnerTime,
    medicationAdminAlertMinutes: b.medicationAdminAlertMinutes,
    mealAdminAlertMinutes: b.mealAdminAlertMinutes,
    maxDaycareCapacity: b.maxDaycareCapacity,
    maxHotelCapacity: b.maxHotelCapacity,
  }));

  const canManagePasswords = canResetUserPasswords(ctx);

  return (
    <TeamBranchClient
      members={members}
      branches={branches}
      canManagePasswords={canManagePasswords}
    />
  );
}
