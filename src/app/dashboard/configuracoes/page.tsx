import { redirect } from "next/navigation";
import { BranchSettingsClient } from "@/components/dashboard/branch-settings-client";
import type { BranchItem } from "@/components/dashboard/team-branch-client";
import { LgpdTransparencyCard } from "@/components/legal/lgpd-transparency-card";
import {
  TenantSubscriptionSection,
  type TenantSubscriptionInvoiceItem,
} from "@/components/dashboard/tenant-subscription-section";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { getLegalTermDocument } from "@/lib/legal-templates";
import { canManageFinancialAndHR } from "@/lib/permissions";
import { generatePixBrCode, normalizePixKey } from "@/lib/pix";
import { prisma } from "@/lib/prisma";

export default async function ConfiguracoesPage() {
  const ctx = await requireScopedAuthContext();

  if (!canManageFinancialAndHR(ctx)) {
    redirect("/dashboard");
  }

  const isTenantAdminOrSupport =
    ctx.role === "TENANT_ADMIN" ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  const [rawBranch, tenantSub, platformSettings, rawSaasInvoices] =
    await Promise.all([
      prisma.branch.findFirst({
        where: {
          id: ctx.branchId,
          tenantId: ctx.tenantId,
        },
      }),
      isTenantAdminOrSupport
        ? prisma.tenant.findUnique({
            where: { id: ctx.tenantId },
            select: {
              planName: true,
              isBillable: true,
              monthlyFee: true,
              billingStatus: true,
              nescauEnabledForTutors: true,
              nescauPausedForTutorsByTenant: true,
              nescauEnabledForStaff: true,
              nescauBasicFaqEnabled: true,
              nescauOperationsEnabled: true,
              nescauFinancialEnabled: true,
              nescauProactiveEnabled: true,
              nescauMarketRadarEnabled: true,
            },
          })
        : Promise.resolve(null),
      isTenantAdminOrSupport
        ? prisma.platformBillingSettings.findUnique({
            where: { id: "default" },
          })
        : Promise.resolve(null),
      isTenantAdminOrSupport
        ? prisma.saasInvoice.findMany({
            where: { tenantId: ctx.tenantId },
            orderBy: [{ referenceMonth: "desc" }, { dueDate: "desc" }],
            take: 12,
            select: {
              id: true,
              referenceMonth: true,
              description: true,
              amount: true,
              dueDate: true,
              status: true,
              paidAt: true,
              paymentProofStatus: true,
              paymentProofUploadedAt: true,
              adminNote: true,
            },
          })
        : Promise.resolve([]),
    ]);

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

  const normalizedPlatformKey = platformSettings?.pixKey
    ? normalizePixKey(platformSettings.pixKey, platformSettings.pixKeyType)
    : "";

  const subscriptionInvoices: TenantSubscriptionInvoiceItem[] = rawSaasInvoices.map(
    (inv) => ({
      id: inv.id,
      referenceMonth: inv.referenceMonth,
      description: inv.description,
      amount: inv.amount,
      dueDate: inv.dueDate.toISOString(),
      status: inv.status,
      paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
      paymentProofStatus: inv.paymentProofStatus,
      paymentProofUploadedAt: inv.paymentProofUploadedAt
        ? inv.paymentProofUploadedAt.toISOString()
        : null,
      adminNote: inv.adminNote,
      pixCode:
        normalizedPlatformKey && inv.amount > 0 && inv.status !== "CANCELLED"
          ? generatePixBrCode({
              pixKey: normalizedPlatformKey,
              merchantName:
                platformSettings?.pixRecipientName ||
                platformSettings?.companyName ||
                "PetFlow",
              merchantCity: platformSettings?.pixCity || "SAO PAULO",
              amount: inv.amount,
              txid: `PFSAAS${inv.id.slice(-16)}`,
            })
          : null,
    })
  );

  const staffTermDoc = getLegalTermDocument("STAFF", {
    tenantName: ctx.tenant.name,
    dpoEmail: platformSettings?.dpoEmail ?? platformSettings?.billingEmail ?? null,
  });

  return (
    <div className="space-y-8">
      <BranchSettingsClient key={branch.id} branch={branch} />
      {isTenantAdminOrSupport && tenantSub && (
        <TenantSubscriptionSection
          planName={tenantSub.planName}
          isBillable={tenantSub.isBillable}
          monthlyFee={tenantSub.monthlyFee}
          billingStatus={tenantSub.billingStatus}
          nescauModules={{
            enabledForTutors: tenantSub.nescauEnabledForTutors,
            pausedForTutorsByTenant: tenantSub.nescauPausedForTutorsByTenant,
            enabledForStaff: tenantSub.nescauEnabledForStaff,
            basicFaq: tenantSub.nescauBasicFaqEnabled,
            operations: tenantSub.nescauOperationsEnabled,
            financial: tenantSub.nescauFinancialEnabled,
            proactive: tenantSub.nescauProactiveEnabled,
            marketRadar: tenantSub.nescauMarketRadarEnabled,
          }}
          invoices={subscriptionInvoices}
        />
      )}
      <LgpdTransparencyCard
        profileType="STAFF"
        termVersion={ctx.lgpdTermVersion ?? staffTermDoc.version}
        acceptedAtIso={ctx.lgpdAcceptedAt ? ctx.lgpdAcceptedAt.toISOString() : null}
        marketingOptIn={false}
        termTitle={staffTermDoc.title}
        termHtml={staffTermDoc.html}
        dpoEmail={platformSettings?.dpoEmail ?? platformSettings?.billingEmail ?? null}
        tenantName={ctx.tenant.name}
      />
    </div>
  );
}
