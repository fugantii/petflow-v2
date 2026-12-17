import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, LogOut, PawPrint } from "lucide-react";
import { logoutAction } from "@/app/actions/auth-actions";
import { MustChangePasswordBanner } from "@/components/auth/must-change-password-banner";
import { LgpdFirstAccessModal } from "@/components/legal/lgpd-first-access-modal";
import { LgpdTransparencyCard } from "@/components/legal/lgpd-transparency-card";
import { NescauWidget } from "@/components/nescau/nescau-widget";
import {
  TutorPortalClient,
  type TutorActivePickupNotice,
  type TutorApprovedAdaptationItem,
  type TutorBathOrderSummary,
  type TutorCoTutorRequestSummary,
  type TutorCoTutorSummary,
  type TutorContractSummary,
  type TutorDogCardData,
  type TutorHotelOrderSummary,
  type TutorLedgerSummary,
  type TutorReplacementCreditSummary,
  type TutorReplacementRequestSummary,
} from "@/components/tutor/tutor-portal-client";
import type {
  TutorAnnouncementItem,
  TutorDirectChatItem,
} from "@/components/tutor/tutor-messages-section";
import type { TutorHotelStayItem } from "@/components/tutor/tutor-stays-section";
import { requireAuthContext } from "@/lib/auth-context";
import { getSaoPauloDayBounds, getSaoPauloTodayDateString } from "@/lib/date";
import { resolveLedgerItemsBreakdown } from "@/lib/finance-breakdown";
import { formatDisplayGreetingName } from "@/lib/format";
import { sanitizeContractHtml } from "@/lib/html-security";
import {
  getLegalTermDocument,
  TUTOR_TERM_VERSION,
} from "@/lib/legal-templates";
import {
  getTenantNescauFlags,
  resolveNescauAccess,
} from "@/lib/nescau-features";
import { generatePixBrCode, normalizePixKey } from "@/lib/pix";
import { extractBranchPricing, getSaoPauloCurrentMonthString } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import {
  buildTodayDiaryPayload,
  resolveDogTodayStatus,
} from "@/lib/tutor-live-status";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function TutorPortalPage() {
  const ctx = await requireAuthContext();

  const canAccessTutorPortal =
    ctx.role === "TUTOR" ||
    ctx.isAlsoTutor ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!canAccessTutorPortal || !ctx.tenantId) {
    redirect(ctx.isSuperAdmin ? "/super-admin" : "/dashboard");
  }

  const isInternalAlsoTutor = ctx.role !== "TUTOR";
  const greetingName = formatDisplayGreetingName(ctx.name);

  const nescauFlags = await getTenantNescauFlags(ctx.tenantId);
  const nescauAccess = resolveNescauAccess(nescauFlags, ctx);

  // Busca Tutor principal ou CoTutor vinculado ao usuário logado dentro do tenant
  const [directTutor, coTutorLinks] = await Promise.all([
    prisma.tutor.findFirst({
      where: {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
      },
      select: {
        id: true,
        branchId: true,
        name: true,
        exemptFromServiceFees: true,
        authorizedPickups: true,
      },
    }),
    prisma.coTutor.findMany({
      where: {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
      },
      select: {
        tutorId: true,
        relationship: true,
        tutor: {
          select: {
            id: true,
            branchId: true,
            name: true,
            exemptFromServiceFees: true,
            authorizedPickups: true,
          },
        },
      },
    }),
  ]);

  const tutorIds = Array.from(
    new Set([
      ...(directTutor ? [directTutor.id] : []),
      ...coTutorLinks.map((c) => c.tutorId),
    ])
  );

  const dogLinks =
    tutorIds.length > 0
      ? await prisma.dogTutorLink.findMany({
          where: {
            tenantId: ctx.tenantId,
            tutorId: { in: tutorIds },
            dog: { isActive: true },
          },
          include: {
            dog: {
              include: {
                branch: {
                  select: {
                    id: true,
                    name: true,
                    latitude: true,
                    longitude: true,
                    geofenceRadiusMeters: true,
                    defaultHotelDailyRate: true,
                    hotelExtraHourRate: true,
                    hotelExtraHourToleranceMinutes: true,
                  },
                },
                vaccineRecords: {
                  orderBy: { expiresAt: "desc" },
                },
              },
            },
          },
        })
      : [];

  // Deduplica cães caso o usuário seja tutor e co-tutor ao mesmo tempo
  const uniqueDogsMap = new Map<string, (typeof dogLinks)[number]["dog"]>();
  for (const link of dogLinks) {
    uniqueDogsMap.set(link.dog.id, link.dog);
  }
  const rawDogs = Array.from(uniqueDogsMap.values());
  const dogIds = rawDogs.map((d) => d.id);
  const tutorBranchIds = Array.from(
    new Set([
      ...(directTutor ? [directTutor.branchId] : []),
      ...coTutorLinks.map((c) => c.tutor.branchId),
      ...rawDogs.map((d) => d.branchId),
    ])
  );
  const now = new Date();
  const todaySP = getSaoPauloTodayDateString(now);
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(todaySP);
  const expiringThreshold = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const [todayYearNum, todayMonthNum, todayDayNum] = todaySP
    .split("-")
    .map(Number);
  const todayUTC = Date.UTC(todayYearNum, todayMonthNum - 1, todayDayNum);

  const ownDogBirthdays = rawDogs
    .map((dog) => {
      if (!dog.birthDate) return null;
      const bStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(dog.birthDate);
      const [bY, bM, bD] = bStr.split("-").map(Number);
      const bThisYearUTC = Date.UTC(todayYearNum, bM - 1, bD);
      const daysUntil = Math.round(
        (bThisYearUTC - todayUTC) / (24 * 60 * 60 * 1000)
      );
      if (daysUntil < 0 || daysUntil > 3) return null;
      return {
        dogId: dog.id,
        dogName: dog.name,
        turningAge: Math.max(0, todayYearNum - bY),
        daysUntil,
        isToday: daysUntil === 0,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const branchDogsWithBirthdays =
    tutorBranchIds.length > 0
      ? await prisma.dog.findMany({
          where: {
            tenantId: ctx.tenantId,
            branchId: { in: tutorBranchIds },
            isActive: true,
            birthDate: { not: null },
          },
          select: {
            name: true,
            breed: true,
            birthDate: true,
          },
        })
      : [];

  const branchBirthdaysMural = branchDogsWithBirthdays
    .map((dog) => {
      if (!dog.birthDate) return null;
      const bStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(dog.birthDate);
      const [, bM, bD] = bStr.split("-").map(Number);
      if (bM !== todayMonthNum) return null;
      const firstName = dog.name.trim().split(/\s+/)[0] || dog.name;
      return {
        firstName,
        breed: dog.breed,
        dayOfMonth: bD,
        dayMonth: `${String(bD).padStart(2, "0")}/${String(bM).padStart(2, "0")}`,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.firstName.localeCompare(b.firstName))
    .map(({ firstName, breed, dayMonth }) => ({ firstName, breed, dayMonth }));

  const [
    hotelStayRows,
    todayDiaryRows,
    rawPickupNotices,
    rawRecentBaths,
    rawRecentHotels,
    rawCoTutors,
    rawApprovedAdaptations,
    rawContracts,
    rawLedgerEntries,
    rawAnnouncements,
    rawDirectMessages,
    rawReplacementCredits,
    rawReplacementRequests,
    rawCoTutorRequests,
  ] =
    tutorIds.length > 0
      ? await Promise.all([
          dogIds.length > 0
            ? prisma.attendance.findMany({
                where: {
                  tenantId: ctx.tenantId,
                  dogId: { in: dogIds },
                  modality: "HOTEL",
                  status: { in: ["PRESENT", "CHECKED_OUT"] },
                },
                include: {
                  dog: { select: { name: true } },
                  branch: { select: { name: true } },
                  _count: { select: { medicationItems: true } },
                },
                orderBy: [{ checkInAt: "desc" }, { date: "desc" }],
                take: 25,
              })
            : Promise.resolve([]),
          dogIds.length > 0
            ? prisma.attendance.findMany({
                where: {
                  tenantId: ctx.tenantId,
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
                orderBy: [{ checkInAt: "desc" }, { id: "desc" }],
              })
            : Promise.resolve([]),
          prisma.pickupNotice.findMany({
            where: {
              tenantId: ctx.tenantId,
              tutorId: { in: tutorIds },
              dismissedAt: null,
              createdAt: { gte: startOfDay, lte: endOfDay },
            },
            orderBy: { createdAt: "desc" },
          }),
          prisma.bathAppointment.findMany({
            where: {
              tenantId: ctx.tenantId,
              tutorId: { in: tutorIds },
            },
            include: {
              dog: { select: { name: true } },
            },
            orderBy: [{ scheduledDate: "desc" }, { id: "desc" }],
            take: 15,
          }),
          prisma.hotelReservation.findMany({
            where: {
              tenantId: ctx.tenantId,
              tutorId: { in: tutorIds },
            },
            include: {
              dog: { select: { name: true } },
            },
            orderBy: [{ checkInDate: "desc" }],
            take: 15,
          }),
          prisma.coTutor.findMany({
            where: {
              tenantId: ctx.tenantId,
              tutorId: { in: tutorIds },
            },
            orderBy: { name: "asc" },
          }),
          dogIds.length > 0
            ? prisma.attendance.findMany({
                where: {
                  tenantId: ctx.tenantId,
                  dogId: { in: dogIds },
                  modality: "ADAPTATION",
                  adaptationReport: { not: null },
                  adaptationApprovedAt: { not: null },
                },
                include: {
                  dog: { select: { name: true } },
                  branch: { select: { name: true } },
                },
                orderBy: [{ adaptationApprovedAt: "desc" }],
                take: 10,
              })
            : Promise.resolve([]),
          prisma.contract.findMany({
            where: {
              tenantId: ctx.tenantId,
              tutorId: { in: tutorIds },
              status: { in: ["PENDING_SIGNATURE", "SIGNED"] },
            },
            include: {
              branch: { select: { name: true } },
              tutor: { select: { name: true } },
            },
            orderBy: { createdAt: "desc" },
          }),
          prisma.ledgerEntry.findMany({
            where: {
              tenantId: ctx.tenantId,
              tutorId: { in: tutorIds },
            },
            select: {
              id: true,
              category: true,
              description: true,
              amount: true,
              referenceMonth: true,
              status: true,
              paidAt: true,
              createdAt: true,
              itemsBreakdown: true,
              paymentProofStatus: true,
              paymentProofUploadedAt: true,
              dog: { select: { name: true } },
              branch: {
                select: {
                  name: true,
                  pixKey: true,
                  pixKeyType: true,
                  pixRecipientName: true,
                  pixCity: true,
                  closingTime: true,
                  lateFeePerBlock: true,
                  lateFeeBlockMinutes: true,
                  price1xWeek: true,
                  price2xWeek: true,
                  price3xWeek: true,
                  price4xWeek: true,
                  price5xWeek: true,
                  extraDayPrice: true,
                  defaultHotelDailyRate: true,
                  siblingDiscountPercent: true,
                },
              },
              tutor: {
                select: {
                  exemptFromServiceFees: true,
                  dogLinks: {
                    where: { dog: { isActive: true } },
                    select: {
                      dog: {
                        select: {
                          id: true,
                          name: true,
                          breed: true,
                          fixedWeekdays: true,
                          isActive: true,
                        },
                      },
                    },
                  },
                },
              },
            },
            orderBy: [{ referenceMonth: "desc" }, { createdAt: "desc" }],
            take: 50,
          }),
          tutorBranchIds.length > 0
            ? prisma.message.findMany({
                where: {
                  tenantId: ctx.tenantId,
                  branchId: { in: tutorBranchIds },
                  channel: "ANNOUNCEMENT",
                },
                include: {
                  branch: { select: { name: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 20,
              })
            : Promise.resolve([]),
          prisma.message.findMany({
            where: {
              tenantId: ctx.tenantId,
              channel: "TUTOR_DIRECT",
              tutorId: { in: tutorIds },
            },
            include: {
              sender: { select: { role: true } },
            },
            orderBy: { createdAt: "asc" },
            take: 150,
          }),
          prisma.replacementCredit.findMany({
            where: {
              tenantId: ctx.tenantId,
              tutorId: { in: tutorIds },
              status: "AVAILABLE",
              expiresAt: { gte: now },
            },
            include: {
              dog: { select: { id: true, name: true, fixedWeekdays: true } },
              sourceAttendance: { select: { date: true } },
            },
            orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
          }),
          prisma.replacementRequest.findMany({
            where: {
              tenantId: ctx.tenantId,
              tutorId: { in: tutorIds },
              requestedDate: { startsWith: todaySP.slice(0, 7) },
            },
            include: {
              dog: { select: { name: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 20,
          }),
          directTutor
            ? prisma.coTutorRequest.findMany({
                where: {
                  tenantId: ctx.tenantId,
                  requestedByTutorId: directTutor.id,
                },
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  phone: true,
                  relationship: true,
                  cpfMasked: true,
                  status: true,
                  adminNote: true,
                  createdAt: true,
                },
                orderBy: { createdAt: "desc" },
                take: 15,
              })
            : Promise.resolve([]),
        ])
      : [[], [], [], [], [], [], [], [], [], [], [], [], [], []];

  const todayDiaryByDogId = new Map<string, (typeof todayDiaryRows)[number]>();
  for (const row of todayDiaryRows) {
    if (!todayDiaryByDogId.has(row.dogId)) {
      todayDiaryByDogId.set(row.dogId, row);
    }
  }

  const dogs: TutorDogCardData[] = rawDogs.map((dog) => {
    const todayDiary = todayDiaryByDogId.get(dog.id);
    const resolvedStatus = resolveDogTodayStatus(todayDiary, todaySP);
    const diaryPayload = buildTodayDiaryPayload(todayDiary, todaySP);

    return {
      id: dog.id,
      name: dog.name,
      breed: dog.breed,
      size: dog.size,
      photoUrl: dog.photoUrl,
      allergies: dog.allergies,
      feedingInstructions: dog.feedingInstructions,
      hasBreakfast: dog.hasBreakfast,
      hasLunch: dog.hasLunch,
      hasDinner: dog.hasDinner,
      fixedWeekdays: dog.fixedWeekdays,
      branchId: dog.branch.id,
      branchName: dog.branch.name,
      branchLatitude: dog.branch.latitude,
      branchLongitude: dog.branch.longitude,
      branchGeofenceRadiusMeters: dog.branch.geofenceRadiusMeters,
      branchHotelDailyRate: Number(dog.branch.defaultHotelDailyRate),
      branchHotelExtraHourRate: dog.branch.hotelExtraHourRate,
      branchHotelExtraHourToleranceMinutes:
        dog.branch.hotelExtraHourToleranceMinutes,
      todayStatus: resolvedStatus.todayStatus,
      checkedOutAt: resolvedStatus.checkedOutAt,
      todayDiary: diaryPayload,
      vaccines: dog.vaccineRecords.map((v) => ({
        id: v.id,
        name: v.name,
        appliedAt: v.appliedAt.toISOString(),
        expiresAt: v.expiresAt.toISOString(),
        verifiedByVet: v.verifiedByVet,
        status:
          v.expiresAt < now
            ? "EXPIRED"
            : v.expiresAt <= expiringThreshold
              ? "EXPIRING"
              : "VALID",
      })),
    };
  });

  const dogNameById = new Map(dogs.map((d) => [d.id, d.name]));

  const activePickupNotices: TutorActivePickupNotice[] = rawPickupNotices.map(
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

  const hotelStays: TutorHotelStayItem[] = hotelStayRows.map((row) => ({
    id: row.id,
    dogId: row.dogId,
    dogName: row.dog.name,
    branchName: row.branch.name,
    date: row.date,
    status: row.status,
    checkInAt: row.checkInAt ? row.checkInAt.toISOString() : null,
    checkOutAt: row.checkOutAt ? row.checkOutAt.toISOString() : null,
    belongingsCount: row.belongings.length,
    medicationCount: row._count.medicationItems,
    checkoutBelongingsConfirmed: row.checkoutBelongingsConfirmed,
    checkoutConfirmedByName: row.checkoutConfirmedByName,
    checkoutConfirmedAt: row.checkoutConfirmedAt
      ? row.checkoutConfirmedAt.toISOString()
      : null,
  }));

  const recentBaths: TutorBathOrderSummary[] = rawRecentBaths.map((b) => ({
    id: b.id,
    dogName: b.dog.name,
    scheduledDate: b.scheduledDate,
    scheduledTime: b.scheduledTime,
    serviceType: b.serviceType,
    price: Number(b.price),
    status: b.status,
  }));

  const recentHotelReservations: TutorHotelOrderSummary[] =
    rawRecentHotels.map((r) => ({
      id: r.id,
      dogName: r.dog.name,
      checkInDate: r.checkInDate.toISOString(),
      checkOutDate: r.checkOutDate.toISOString(),
      expectedCheckInTime: r.expectedCheckInTime,
      expectedCheckOutTime: r.expectedCheckOutTime,
      estimatedDays: r.estimatedDays,
      estimatedExtraHours: r.estimatedExtraHours,
      dailyRate: Number(r.dailyRate),
      extraHourRate: r.extraHourRate,
      dailyCapApplied: r.dailyCapApplied,
      status: r.status,
      notes: r.notes,
    }));

  const coTutors: TutorCoTutorSummary[] = rawCoTutors.map((c) => ({
    id: c.id,
    name: c.name,
    relationship: c.relationship,
    phone: c.phone,
    email: c.email,
    cpfMasked: c.cpfMasked,
  }));

  const coTutorRequests: TutorCoTutorRequestSummary[] = rawCoTutorRequests.map(
    (r) => ({
      id: r.id,
      fullName: r.fullName,
      email: r.email,
      phone: r.phone,
      relationship: r.relationship ?? "Autorizado(a)",
      cpfMasked: r.cpfMasked,
      status: r.status,
      adminNote: r.adminNote,
      createdAt: r.createdAt.toISOString(),
    })
  );

  const approvedAdaptations: TutorApprovedAdaptationItem[] =
    rawApprovedAdaptations.map((att) => ({
      id: att.id,
      dogName: att.dog.name,
      branchName: att.branch.name,
      date: att.date,
      adaptationReport: att.adaptationReport ?? "",
      approvedAt: att.adaptationApprovedAt
        ? att.adaptationApprovedAt.toISOString()
        : att.date,
    }));

  const contracts: TutorContractSummary[] = rawContracts.map((c) => ({
    id: c.id,
    type: c.type,
    title: c.title,
    contentHtml: sanitizeContractHtml(c.contentHtml),
    monthlyAmount: Number(c.monthlyAmount),
    status: c.status,
    branchName: c.branch.name,
    tutorName: c.tutor.name,
    signedAt: c.signedAt ? c.signedAt.toISOString() : null,
    signedIp: c.signedIp,
    createdAt: c.createdAt.toISOString(),
  }));

  const currentMonthSP = getSaoPauloCurrentMonthString(now);
  const ledgerEntries: TutorLedgerSummary[] = rawLedgerEntries.map((l) => {
    const amount = Number(l.amount);
    const itemsBreakdown = resolveLedgerItemsBreakdown({
      rawItemsBreakdown: l.itemsBreakdown,
      category: l.category,
      description: l.description,
      amount,
      dogName: l.dog?.name ?? null,
      tutorDogs: l.tutor.dogLinks.map((dl) => dl.dog),
      branchPricing: extractBranchPricing(l.branch),
      exemptFromServiceFees: l.tutor.exemptFromServiceFees,
    });

    const normalizedPixKey = l.branch.pixKey
      ? normalizePixKey(l.branch.pixKey, l.branch.pixKeyType)
      : "";
    const pixCode =
      l.status === "OPEN" && amount > 0 && normalizedPixKey
        ? generatePixBrCode({
            pixKey: normalizedPixKey,
            merchantName:
              l.branch.pixRecipientName || ctx.tenant?.name || l.branch.name,
            merchantCity: l.branch.pixCity || "SAO PAULO",
            amount,
            txid: `PF${l.id.slice(-18)}`,
          })
        : null;

    return {
      id: l.id,
      category: l.category,
      description: l.description,
      amount,
      referenceMonth: l.referenceMonth,
      status: l.status,
      dogName: l.dog?.name ?? null,
      paidAt: l.paidAt ? l.paidAt.toISOString() : null,
      createdAt: l.createdAt.toISOString(),
      itemsBreakdown,
      paymentProofStatus: l.paymentProofStatus ?? "NONE",
      paymentProofUploadedAt: l.paymentProofUploadedAt
        ? l.paymentProofUploadedAt.toISOString()
        : null,
      pixCode,
      pixRecipientName:
        l.branch.pixRecipientName || ctx.tenant?.name || l.branch.name,
      pixCity: l.branch.pixCity || "SAO PAULO",
    };
  });

  const announcements: TutorAnnouncementItem[] = rawAnnouncements.map((a) => ({
    id: a.id,
    branchName: a.branch.name,
    senderName: a.senderName,
    content: a.content,
    attachmentUrl: a.attachmentUrl,
    createdAt: a.createdAt.toISOString(),
  }));

  const directMessages: TutorDirectChatItem[] = rawDirectMessages
    .filter((m) => Boolean(m.tutorId))
    .map((m) => ({
      id: m.id,
      tutorId: m.tutorId as string,
      senderUserId: m.senderUserId,
      senderName: m.senderName,
      isFromStaff: m.sender.role !== "TUTOR",
      content: m.content,
      attachmentUrl: m.attachmentUrl,
      createdAt: m.createdAt.toISOString(),
    }));

  const unreadMessagesCount = rawDirectMessages.filter(
    (m) => m.sender.role !== "TUTOR" && m.readByTutorAt === null
  ).length;

  const replacementCredits: TutorReplacementCreditSummary[] =
    rawReplacementCredits.map((c) => ({
      id: c.id,
      dogId: c.dogId,
      dogName: c.dog.name,
      dogFixedWeekdays: c.dog.fixedWeekdays,
      referenceMonth: c.referenceMonth,
      expiresAt: c.expiresAt.toISOString(),
      sourceDate: c.sourceAttendance.date,
      reason: c.reason,
    }));

  const replacementRequests: TutorReplacementRequestSummary[] =
    rawReplacementRequests.map((r) => ({
      id: r.id,
      dogId: r.dogId,
      dogName: r.dog.name,
      requestedDate: r.requestedDate,
      tutorNote: r.tutorNote,
      status: r.status,
      adminNote: r.adminNote,
      createdAt: r.createdAt.toISOString(),
    }));

  const defaultTutorId = directTutor?.id ?? tutorIds[0] ?? null;

  const hasExemptBenefit =
    ctx.exemptFromServiceFees ||
    Boolean(directTutor?.exemptFromServiceFees) ||
    coTutorLinks.some((c) => c.tutor.exemptFromServiceFees);

  const authorizedPickupsText =
    directTutor?.authorizedPickups ??
    coTutorLinks.find((c) => c.tutor.authorizedPickups)?.tutor
      .authorizedPickups ??
    null;

  const platformSettings = await prisma.platformBillingSettings.findUnique({
    where: { id: "default" },
    select: { dpoEmail: true, billingEmail: true },
  });
  const dpoEmail =
    platformSettings?.dpoEmail ?? platformSettings?.billingEmail ?? null;
  const tutorTermDoc = getLegalTermDocument("TUTOR", {
    tenantName: ctx.tenant?.name ?? null,
    dpoEmail,
  });
  const requiresTutorLgpd =
    !ctx.isSuperAdmin &&
    (!ctx.lgpdAcceptedAt || ctx.lgpdTermVersion !== TUTOR_TERM_VERSION);

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3E2723]">
      <MustChangePasswordBanner
        mustChangePassword={ctx.mustChangePassword && !ctx.isSuperAdmin}
        userEmail={ctx.email}
        userName={ctx.name}
      />
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF] print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            {ctx.tenant?.logoUrl ? (
              <Image
                src={ctx.tenant.logoUrl}
                alt={ctx.tenant.name}
                width={120}
                height={48}
                unoptimized
                className="h-12 w-auto max-w-[120px] object-contain"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                <PawPrint className="h-5 w-5" />
              </div>
            )}
            <div>
              <h1 className="text-lg font-semibold text-[#3E2723]">
                Olá, {greetingName}
              </h1>
              <p className="text-xs text-[#6D4C41]">
                Portal do Tutor • {ctx.tenant?.name}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isInternalAlsoTutor ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19]"
              >
                <ArrowLeft className="h-4 w-4" />
                Voltar ao Painel da Creche
              </Link>
            ) : null}

            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-sm font-medium text-[#3E2723] hover:bg-[#FAF6F0]"
              >
                <LogOut className="h-4 w-4 text-[#7C4A21]" />
                Sair
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 print:max-w-none print:p-0">
        <TutorPortalClient
          todaySP={todaySP}
          currentMonthSP={currentMonthSP}
          tenantName={ctx.tenant?.name ?? "PetFlow"}
          requiresLgpdAcceptance={false}
          hasExemptBenefit={hasExemptBenefit}
          dogs={dogs}
          activePickupNotices={activePickupNotices}
          hotelStays={hotelStays}
          recentBaths={recentBaths}
          recentHotelReservations={recentHotelReservations}
          coTutors={coTutors}
          coTutorRequests={coTutorRequests}
          isPrimaryTutor={Boolean(directTutor)}
          approvedAdaptations={approvedAdaptations}
          contracts={contracts}
          ledgerEntries={ledgerEntries}
          authorizedPickupsText={authorizedPickupsText}
          currentUserId={ctx.userId}
          defaultTutorId={defaultTutorId}
          announcements={announcements}
          directMessages={directMessages}
          unreadMessagesCount={unreadMessagesCount}
          replacementCredits={replacementCredits}
          replacementRequests={replacementRequests}
          ownDogBirthdays={ownDogBirthdays}
          branchBirthdaysMural={branchBirthdaysMural}
        />
        <div className="mt-8">
          <LgpdTransparencyCard
            profileType="TUTOR"
            termVersion={ctx.lgpdTermVersion ?? tutorTermDoc.version}
            acceptedAtIso={ctx.lgpdAcceptedAt ? ctx.lgpdAcceptedAt.toISOString() : null}
            marketingOptIn={ctx.lgpdMarketingOptIn}
            termTitle={tutorTermDoc.title}
            termHtml={tutorTermDoc.html}
            dpoEmail={dpoEmail}
            tenantName={ctx.tenant?.name ?? "PetFlow"}
          />
        </div>
      </main>

      <LgpdFirstAccessModal
        open={requiresTutorLgpd}
        profileType="TUTOR"
        termVersion={tutorTermDoc.version}
        title={tutorTermDoc.title}
        termHtml={tutorTermDoc.html}
        tenantName={ctx.tenant?.name ?? "PetFlow"}
      />

      <footer className="border-t border-[#E6D9C8] bg-[#FFFFFF] px-5 py-4 text-xs text-[#6D4C41] print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <span>PetFlow • Plataforma de Gestão & Portal do Tutor</span>
          <div className="flex items-center gap-4">
            <Link href="/privacidade" className="hover:text-[#7C4A21] hover:underline">
              Política de Privacidade (LGPD)
            </Link>
            <Link href="/termos" className="hover:text-[#7C4A21] hover:underline">
              Termos de Uso
            </Link>
          </div>
        </div>
      </footer>

      {nescauAccess.isTutor ? (
        <NescauWidget
          contextMode="tutor"
          tenantName={ctx.tenant?.name ?? "PetFlow"}
          isSuperAdmin={ctx.isSuperAdmin}
          canUseBasicFaq={nescauAccess.canUseBasicFaq}
          canSeeDiagnostics={
            ctx.isSuperAdmin ||
            ctx.role === "SUPER_ADMIN" ||
            ctx.role === "TENANT_ADMIN"
          }
        />
      ) : null}
    </div>
  );
}
