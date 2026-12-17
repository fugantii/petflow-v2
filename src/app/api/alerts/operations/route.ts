import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import {
  MEAL_SLOT_LABELS,
  MEDICATION_FORM_LABELS,
  isManagementRole,
  type MealSlotKey,
} from "@/lib/constants";
import { buildSaoPauloDateTime, getSaoPauloTodayDateString } from "@/lib/date";
import { getSaoPauloDayBounds } from "@/lib/date";
import {
  getEffectiveMealStatusForToday,
  getPresentAttendancesForToday,
} from "@/lib/diary-helpers";
import {
  getTenantNescauFlags,
  resolveNescauAccess,
} from "@/lib/nescau-features";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (ctx.role === "TUTOR" || !ctx.tenantId || !ctx.branchId) {
    return NextResponse.json(
      { error: "Sem permissão para consultar alertas operacionais." },
      { status: 403 }
    );
  }

  const now = new Date();
  const todaySP = getSaoPauloTodayDateString(now);
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(todaySP);
  const isAdminOrManager = isManagementRole(
    ctx.role,
    ctx.jobRoles,
    ctx.isSuperAdmin
  );
  const isMonitorOrStaff =
    ctx.jobRoles.includes("MONITOR") || ctx.role === "STAFF";
  const canManageOpsAdmin = canManageOperationsAdmin(ctx);
  const nescauFlags = await getTenantNescauFlags(ctx.tenantId);
  const nescauAccess = resolveNescauAccess(nescauFlags, ctx);
  const canViewProactiveInsights = nescauAccess.canUseProactive;

  const unreadTutorWhere = {
    tenantId: ctx.tenantId,
    branchId: ctx.branchId,
    channel: "TUTOR_DIRECT" as const,
    tutorId: { not: null },
    readByStaffAt: null,
    sender: { role: "TUTOR" as const },
  };

  const [
    branch,
    dueDoseRows,
    presentAttendances,
    rawPickupNotices,
    unreadTutorMessagesCount,
    latestUnreadTutorRow,
    pendingHotelCount,
    pendingBathCount,
    pendingReplacementCount,
    pendingCoTutorCount,
    latestPendingBathRow,
    latestPendingHotelRow,
    latestPendingReplacementRow,
    latestPendingCoTutorRow,
    pendingInsightsCount,
  ] = await Promise.all([
    prisma.branch.findFirst({
      where: { id: ctx.branchId, tenantId: ctx.tenantId },
      select: {
        id: true,
        name: true,
        breakfastTime: true,
        lunchTime: true,
        dinnerTime: true,
        medicationAdminAlertMinutes: true,
        mealAdminAlertMinutes: true,
      },
    }),
    prisma.stayMedicationDoseLog.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        scheduledDate: todaySP,
        administeredAt: null,
        scheduledDateTime: { lte: now },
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
    getPresentAttendancesForToday(ctx.tenantId, ctx.branchId, todaySP),
    prisma.pickupNotice.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        dismissedAt: null,
        createdAt: { gte: startOfDay, lte: endOfDay },
      },
      select: {
        id: true,
        dogIds: true,
        estimatedTime: true,
        arrivedAtGate: true,
        arrivedAtGateAt: true,
        arrivedSource: true,
        tutor: { select: { name: true } },
      },
      orderBy: [
        { arrivedAtGate: "desc" },
        { arrivedAtGateAt: "desc" },
        { createdAt: "desc" },
      ],
    }),
    isAdminOrManager
      ? prisma.message.count({ where: unreadTutorWhere })
      : Promise.resolve(0),
    isAdminOrManager
      ? prisma.message.findFirst({
          where: unreadTutorWhere,
          select: {
            id: true,
            tutorId: true,
            content: true,
            createdAt: true,
            tutor: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve(null),
    canManageOpsAdmin
      ? prisma.hotelReservation.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
        })
      : Promise.resolve(0),
    canManageOpsAdmin
      ? prisma.bathAppointment.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "REQUESTED",
          },
        })
      : Promise.resolve(0),
    canManageOpsAdmin
      ? prisma.replacementRequest.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
        })
      : Promise.resolve(0),
    canManageOpsAdmin
      ? prisma.coTutorRequest.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
        })
      : Promise.resolve(0),
    canManageOpsAdmin
      ? prisma.bathAppointment.findFirst({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "REQUESTED",
          },
          select: {
            id: true,
            scheduledDate: true,
            serviceType: true,
            dog: { select: { name: true } },
            tutor: { select: { name: true } },
          },
          orderBy: { id: "desc" },
        })
      : Promise.resolve(null),
    canManageOpsAdmin
      ? prisma.hotelReservation.findFirst({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
          select: {
            id: true,
            checkInDate: true,
            dog: { select: { name: true } },
            tutor: { select: { name: true } },
          },
          orderBy: { id: "desc" },
        })
      : Promise.resolve(null),
    canManageOpsAdmin
      ? prisma.replacementRequest.findFirst({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
          select: {
            id: true,
            requestedDate: true,
            createdAt: true,
            dog: { select: { name: true } },
            tutor: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve(null),
    canManageOpsAdmin
      ? prisma.coTutorRequest.findFirst({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
          },
          select: {
            id: true,
            fullName: true,
            relationship: true,
            createdAt: true,
            requestedByTutor: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve(null),
    canViewProactiveInsights
      ? prisma.nescauInsight.count({
          where: {
            tenantId: ctx.tenantId,
            branchId: ctx.branchId,
            status: "PENDING",
            OR: [{ expiresAt: null }, { expiresAt: { gte: now } }],
          },
        })
      : Promise.resolve(0),
  ]);

  if (!branch) {
    return NextResponse.json(
      { error: "Filial ativa não encontrada." },
      { status: 404 }
    );
  }

  const medEscalationMinutes = branch.medicationAdminAlertMinutes;
  const mealEscalationMinutes = branch.mealAdminAlertMinutes;

  const dueMedications = dueDoseRows.map((dose) => {
    const overdueMinutes = Math.max(
      0,
      Math.floor((now.getTime() - dose.scheduledDateTime.getTime()) / 60_000)
    );
    return {
      id: dose.id,
      attendanceId: dose.attendanceId,
      dogId: dose.dogId,
      dogName: dose.dog.name,
      medicationName: dose.medicationItem.medicationName,
      dosage: dose.medicationItem.dosage,
      formLabel:
        MEDICATION_FORM_LABELS[dose.medicationItem.formType] ??
        dose.medicationItem.formType,
      scheduledTime: dose.scheduledTime,
      scheduledDateTime: dose.scheduledDateTime.toISOString(),
      overdueMinutes,
      isAdminEscalated: overdueMinutes >= medEscalationMinutes,
    };
  });

  const mealConfig: { key: MealSlotKey; time: string }[] = [
    { key: "breakfast", time: branch.breakfastTime },
    { key: "lunch", time: branch.lunchTime },
    { key: "dinner", time: branch.dinnerTime },
  ];

  const dueMeals = mealConfig
    .map((cfg) => {
      const mealStart = buildSaoPauloDateTime(todaySP, cfg.time);
      if (now < mealStart) {
        return null;
      }

      const pendingDogs = presentAttendances
        .filter((att) => {
          const enabled =
            cfg.key === "breakfast"
              ? att.breakfastEnabled
              : cfg.key === "lunch"
                ? att.lunchEnabled
                : att.dinnerEnabled;
          if (!enabled) return false;
          return !getEffectiveMealStatusForToday(att, cfg.key, todaySP);
        })
        .map((att) => ({
          attendanceId: att.id,
          dogId: att.dogId,
          dogName: att.dog.name,
        }));

      if (pendingDogs.length === 0) {
        return null;
      }

      const overdueMinutes = Math.max(
        0,
        Math.floor((now.getTime() - mealStart.getTime()) / 60_000)
      );

      return {
        key: `${todaySP}-${cfg.key}`,
        meal: cfg.key,
        mealLabel: MEAL_SLOT_LABELS[cfg.key],
        scheduledTime: cfg.time,
        overdueMinutes,
        isAdminEscalated: overdueMinutes >= mealEscalationMinutes,
        pendingDogs,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const latestUnreadTutorMessage =
    isAdminOrManager && latestUnreadTutorRow?.tutorId
      ? {
          id: latestUnreadTutorRow.id,
          tutorId: latestUnreadTutorRow.tutorId,
          tutorName: latestUnreadTutorRow.tutor?.name ?? "Tutor",
          preview: latestUnreadTutorRow.content.slice(0, 90),
          createdAt: latestUnreadTutorRow.createdAt.toISOString(),
        }
      : null;

  const presentDogNameById = new Map<string, string>();
  for (const att of presentAttendances) {
    if (!presentDogNameById.has(att.dogId)) {
      presentDogNameById.set(att.dogId, att.dog.name);
    }
  }

  const activePickupNotices = rawPickupNotices
    .map((n) => {
      const dogNames = n.dogIds
        .map((id) => presentDogNameById.get(id))
        .filter((name): name is string => Boolean(name));
      if (dogNames.length === 0) return null;
      return {
        id: n.id,
        dogNames,
        tutorName: n.tutor.name,
        estimatedTime: n.estimatedTime,
        arrivedAtGate: n.arrivedAtGate,
        arrivedAtGateAt: n.arrivedAtGateAt
          ? n.arrivedAtGateAt.toISOString()
          : null,
        arrivedSource: n.arrivedSource ?? null,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const pendingOrdersCount =
    pendingHotelCount +
    pendingBathCount +
    pendingReplacementCount +
    pendingCoTutorCount;

  const latestPendingBathRequest =
    canManageOpsAdmin && latestPendingBathRow
      ? {
          id: latestPendingBathRow.id,
          dogName: latestPendingBathRow.dog.name,
          tutorName: latestPendingBathRow.tutor.name,
          serviceName: latestPendingBathRow.serviceType,
          scheduledDate: latestPendingBathRow.scheduledDate,
        }
      : null;

  const latestPendingHotelReservation =
    canManageOpsAdmin && latestPendingHotelRow
      ? {
          id: latestPendingHotelRow.id,
          dogName: latestPendingHotelRow.dog.name,
          tutorName: latestPendingHotelRow.tutor.name,
          checkInDate: latestPendingHotelRow.checkInDate.toISOString(),
        }
      : null;

  const latestPendingReplacementRequest =
    canManageOpsAdmin && latestPendingReplacementRow
      ? {
          id: latestPendingReplacementRow.id,
          dogName: latestPendingReplacementRow.dog.name,
          tutorName: latestPendingReplacementRow.tutor.name,
          requestedDate: latestPendingReplacementRow.requestedDate,
          createdAt: latestPendingReplacementRow.createdAt.toISOString(),
        }
      : null;

  const latestPendingCoTutorRequest =
    canManageOpsAdmin && latestPendingCoTutorRow
      ? {
          id: latestPendingCoTutorRow.id,
          fullName: latestPendingCoTutorRow.fullName,
          relationship: latestPendingCoTutorRow.relationship ?? "Autorizado(a)",
          tutorName: latestPendingCoTutorRow.requestedByTutor.name,
          createdAt: latestPendingCoTutorRow.createdAt.toISOString(),
        }
      : null;

  return NextResponse.json({
    branchId: branch.id,
    branchName: branch.name,
    todaySP,
    roles: {
      isMonitorOrStaff,
      isAdminOrManager,
      canManageOpsAdmin,
    },
    config: {
      medicationAdminAlertMinutes: medEscalationMinutes,
      mealAdminAlertMinutes: mealEscalationMinutes,
    },
    dueMedications,
    escalatedMedications: dueMedications.filter((m) => m.isAdminEscalated),
    dueMeals,
    escalatedMeals: dueMeals.filter((m) => m.isAdminEscalated),
    activePickupNotices,
    unreadTutorMessagesCount,
    latestUnreadTutorMessage,
    pendingHotelCount,
    pendingBathCount,
    pendingReplacementCount,
    pendingCoTutorCount,
    pendingOrdersCount,
    pendingInsightsCount,
    latestPendingBathRequest,
    latestPendingHotelReservation,
    latestPendingReplacementRequest,
    latestPendingCoTutorRequest,
  });
  } catch (err) {
    console.error("Erro ao consultar alertas operacionais:", err);
    return NextResponse.json(
      { error: "Erro interno ao consultar alertas operacionais." },
      { status: 500 }
    );
  }
}
