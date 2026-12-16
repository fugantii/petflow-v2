import { redirect } from "next/navigation";
import { BranchSettingsClient } from "@/components/dashboard/branch-settings-client";
import type { BranchItem } from "@/components/dashboard/team-branch-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { canManageFinancialAndHR } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function ConfiguracoesPage() {
  const ctx = await requireScopedAuthContext();

  if (!canManageFinancialAndHR(ctx)) {
    redirect("/dashboard");
  }

  const rawBranch = await prisma.branch.findFirst({
    where: {
      id: ctx.branchId,
      tenantId: ctx.tenantId,
    },
  });

  if (!rawBranch) {
    redirect("/dashboard");
  }

  const branch: BranchItem = {
    id: rawBranch.id,
    name: rawBranch.name,
    address: rawBranch.address,
    phone: rawBranch.phone,
    latitude: rawBranch.latitude,
    longitude: rawBranch.longitude,
    geofenceRadiusMeters: rawBranch.geofenceRadiusMeters,
    closingTime: rawBranch.closingTime,
    lateFeeToleranceMinutes: rawBranch.lateFeeToleranceMinutes,
    lateFeePerBlock: Number(rawBranch.lateFeePerBlock),
    lateFeeBlockMinutes: rawBranch.lateFeeBlockMinutes,
    price1xWeek: Number(rawBranch.price1xWeek),
    price2xWeek: Number(rawBranch.price2xWeek),
    price3xWeek: Number(rawBranch.price3xWeek),
    price4xWeek: Number(rawBranch.price4xWeek),
    price5xWeek: Number(rawBranch.price5xWeek),
    extraDayPrice: Number(rawBranch.extraDayPrice),
    defaultHotelDailyRate: Number(rawBranch.defaultHotelDailyRate),
    hotelExtraHourRate: rawBranch.hotelExtraHourRate,
    hotelExtraHourToleranceMinutes: rawBranch.hotelExtraHourToleranceMinutes,
    siblingDiscountPercent: Number(rawBranch.siblingDiscountPercent),
    breakfastTime: rawBranch.breakfastTime,
    lunchTime: rawBranch.lunchTime,
    dinnerTime: rawBranch.dinnerTime,
    medicationAdminAlertMinutes: rawBranch.medicationAdminAlertMinutes,
    mealAdminAlertMinutes: rawBranch.mealAdminAlertMinutes,
    maxDaycareCapacity: rawBranch.maxDaycareCapacity,
    maxHotelCapacity: rawBranch.maxHotelCapacity,
    pixKey: rawBranch.pixKey,
    pixKeyType: rawBranch.pixKeyType,
    pixRecipientName: rawBranch.pixRecipientName,
    pixCity: rawBranch.pixCity,
  };

  return <BranchSettingsClient key={branch.id} branch={branch} />;
}
