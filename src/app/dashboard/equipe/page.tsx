import { redirect } from "next/navigation";
import {
  TeamBranchClient,
  type BranchItem,
  type TeamMemberItem,
} from "@/components/dashboard/team-branch-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export default async function EquipePage() {
  const ctx = await requireScopedAuthContext();

  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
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
    breakfastTime: b.breakfastTime,
    lunchTime: b.lunchTime,
    dinnerTime: b.dinnerTime,
    medicationAdminAlertMinutes: b.medicationAdminAlertMinutes,
    mealAdminAlertMinutes: b.mealAdminAlertMinutes,
    maxDaycareCapacity: b.maxDaycareCapacity,
    maxHotelCapacity: b.maxHotelCapacity,
  }));

  const canManagePasswords =
    ctx.role === "TENANT_ADMIN" || (ctx.isSuperAdmin && ctx.isSupportMode);

  return (
    <TeamBranchClient
      members={members}
      branches={branches}
      canManagePasswords={canManagePasswords}
    />
  );
}
