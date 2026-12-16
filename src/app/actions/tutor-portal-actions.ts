"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthContext } from "@/lib/auth-context";
import {
  buildSaoPauloDateTime,
  formatTimeSP,
  getSaoPauloDayBounds,
  getSaoPauloTodayDateString,
  normalizeTimeHHMM,
} from "@/lib/date";
import { calculateHaversineDistanceMeters } from "@/lib/geo";
import { calculateHotelStayBilling } from "@/lib/hotel-pricing";
import { prisma } from "@/lib/prisma";

export interface TutorPortalActionResult {
  ok: boolean;
  message: string;
  withinRadius?: boolean;
  outOfRange?: boolean;
  branchNotConfigured?: boolean;
  distanceMeters?: number | null;
  radiusMeters?: number | null;
}

const VALID_ESTIMATED_TIMES = new Set([
  "Em 20 min",
  "Em 30 min",
  "Em 45 min",
  "Em 1 hora",
]);

async function resolveVerifiedTutorAccess() {
  const ctx = await requireAuthContext();
  const canAccessTutorPortal =
    ctx.role === "TUTOR" ||
    ctx.isAlsoTutor ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!canAccessTutorPortal || !ctx.tenantId) {
    return null;
  }

  const [directTutor, coTutorLinks] = await Promise.all([
    prisma.tutor.findFirst({
      where: { tenantId: ctx.tenantId, userId: ctx.userId },
      select: { id: true, name: true },
    }),
    prisma.coTutor.findMany({
      where: { tenantId: ctx.tenantId, userId: ctx.userId },
      select: { tutorId: true },
    }),
  ]);

  const allowedTutorIds = Array.from(
    new Set([
      ...(directTutor ? [directTutor.id] : []),
      ...coTutorLinks.map((c) => c.tutorId),
    ])
  );

  if (allowedTutorIds.length === 0) {
    return null;
  }

  return {
    tenantId: ctx.tenantId,
    directTutorId: directTutor?.id ?? null,
    allowedTutorIds,
  };
}

async function resolveVerifiedDogs(
  tenantId: string,
  allowedTutorIds: string[],
  directTutorId: string | null,
  requestedDogIds: string[]
) {
  const links = await prisma.dogTutorLink.findMany({
    where: {
      tenantId,
      tutorId: { in: allowedTutorIds },
      dogId: { in: requestedDogIds },
      dog: { isActive: true },
    },
    include: {
      dog: {
        select: { id: true, name: true, branchId: true },
      },
    },
    orderBy: [{ isPrimary: "desc" }],
  });

  const byDogId = new Map<
    string,
    { dogId: string; dogName: string; branchId: string; tutorId: string }
  >();
  for (const link of links) {
    const existing = byDogId.get(link.dogId);
    if (!existing || (directTutorId && link.tutorId === directTutorId)) {
      byDogId.set(link.dogId, {
        dogId: link.dog.id,
        dogName: link.dog.name,
        branchId: link.dog.branchId,
        tutorId: link.tutorId,
      });
    }
  }

  return Array.from(byDogId.values());
}

const onTheWaySchema = z.object({
  dogIds: z.array(z.string().min(1)).min(1, "Selecione pelo menos um cão."),
  estimatedTime: z.string().trim().min(1),
});

export async function sendOnTheWayNoticeAction(
  payload: z.infer<typeof onTheWaySchema>
): Promise<TutorPortalActionResult> {
  const access = await resolveVerifiedTutorAccess();
  if (!access) {
    return { ok: false, message: "Acesso restrito ao Portal do Tutor." };
  }

  const parsed = onTheWaySchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  if (!VALID_ESTIMATED_TIMES.has(parsed.data.estimatedTime)) {
    return { ok: false, message: "Previsão de chegada inválida." };
  }

  const verifiedDogs = await resolveVerifiedDogs(
    access.tenantId,
    access.allowedTutorIds,
    access.directTutorId,
    parsed.data.dogIds
  );

  if (verifiedDogs.length === 0) {
    return { ok: false, message: "Nenhum cão válido selecionado." };
  }

  const presentRows = await prisma.attendance.findMany({
    where: {
      tenantId: access.tenantId,
      dogId: { in: verifiedDogs.map((d) => d.dogId) },
      status: "PRESENT",
    },
    select: { dogId: true },
  });
  const presentSet = new Set(presentRows.map((r) => r.dogId));
  const presentDogs = verifiedDogs.filter((d) => presentSet.has(d.dogId));

  if (presentDogs.length === 0) {
    return {
      ok: false,
      message: "Os cães selecionados não estão presentes na unidade no momento.",
    };
  }

  const todaySP = getSaoPauloTodayDateString();
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(todaySP);

  // Agrupa por filial e tutor para criar/atualizar aviso limpo
  const groups = new Map<
    string,
    { branchId: string; tutorId: string; dogIds: string[] }
  >();
  for (const d of presentDogs) {
    const key = `${d.branchId}:${d.tutorId}`;
    const g = groups.get(key) ?? {
      branchId: d.branchId,
      tutorId: d.tutorId,
      dogIds: [],
    };
    g.dogIds.push(d.dogId);
    groups.set(key, g);
  }

  for (const g of groups.values()) {
    const existing = await prisma.pickupNotice.findFirst({
      where: {
        tenantId: access.tenantId,
        branchId: g.branchId,
        tutorId: g.tutorId,
        dismissedAt: null,
        createdAt: { gte: startOfDay, lte: endOfDay },
      },
      orderBy: { createdAt: "desc" },
    });

    if (existing) {
      await prisma.pickupNotice.update({
        where: { id: existing.id },
        data: {
          dogIds: g.dogIds,
          estimatedTime: parsed.data.estimatedTime,
        },
      });
    } else {
      await prisma.pickupNotice.create({
        data: {
          tenantId: access.tenantId,
          branchId: g.branchId,
          tutorId: g.tutorId,
          dogIds: g.dogIds,
          estimatedTime: parsed.data.estimatedTime,
          arrivedAtGate: false,
          viaGps: false,
        },
      });
    }
  }

  revalidatePath("/tutor");
  revalidatePath("/dashboard/tv");
  revalidatePath("/dashboard/presenca");

  const dogNames = presentDogs.map((d) => d.dogName).join(" + ");
  return {
    ok: true,
    message: `Aviso enviado (${parsed.data.estimatedTime}) para retirar ${dogNames}!`,
  };
}

const gateArrivalSchema = z.object({
  dogIds: z.array(z.string().min(1)).min(1, "Selecione pelo menos um cão."),
  useGps: z.boolean().optional().default(false),
  tutorLatitude: z.number().min(-90).max(90).optional().nullable(),
  tutorLongitude: z.number().min(-180).max(180).optional().nullable(),
});

export async function confirmGateArrivalAction(
  payload: z.infer<typeof gateArrivalSchema>
): Promise<TutorPortalActionResult> {
  const access = await resolveVerifiedTutorAccess();
  if (!access) {
    return { ok: false, message: "Acesso restrito ao Portal do Tutor." };
  }

  const parsed = gateArrivalSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const verifiedDogs = await resolveVerifiedDogs(
    access.tenantId,
    access.allowedTutorIds,
    access.directTutorId,
    parsed.data.dogIds
  );

  if (verifiedDogs.length === 0) {
    return { ok: false, message: "Nenhum cão válido selecionado." };
  }

  const presentRows = await prisma.attendance.findMany({
    where: {
      tenantId: access.tenantId,
      dogId: { in: verifiedDogs.map((d) => d.dogId) },
      status: "PRESENT",
    },
    select: { dogId: true },
  });
  const presentSet = new Set(presentRows.map((r) => r.dogId));
  const presentDogs = verifiedDogs.filter((d) => presentSet.has(d.dogId));

  if (presentDogs.length === 0) {
    return {
      ok: false,
      message: "Nenhum dos cães selecionados está presente na unidade agora.",
    };
  }

  const now = new Date();
  const todaySP = getSaoPauloTodayDateString(now);
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(todaySP);

  let calculatedDistanceMeters: number | null = null;
  let radiusMeters = 200;
  let confirmedViaGps = false;

  if (parsed.data.useGps) {
    if (
      parsed.data.tutorLatitude == null ||
      parsed.data.tutorLongitude == null
    ) {
      return {
        ok: false,
        message:
          "Não foi possível capturar suas coordenadas GPS. Tente novamente ou confirme manualmente sem GPS.",
      };
    }

    const branch = await prisma.branch.findFirst({
      where: { id: presentDogs[0].branchId, tenantId: access.tenantId },
      select: {
        latitude: true,
        longitude: true,
        geofenceRadiusMeters: true,
      },
    });

    if (branch?.geofenceRadiusMeters) {
      radiusMeters = branch.geofenceRadiusMeters;
    }

    if (branch?.latitude == null || branch?.longitude == null) {
      return {
        ok: false,
        branchNotConfigured: true,
        message:
          "Esta unidade ainda não configurou as coordenadas da portaria para validação por GPS. Você pode confirmar sua chegada manualmente sem GPS.",
      };
    }

    // LGPD: cálculo estritamente em memória; tutorLatitude e tutorLongitude nunca são gravados em banco ou logs.
    calculatedDistanceMeters = Math.round(
      calculateHaversineDistanceMeters(
        parsed.data.tutorLatitude,
        parsed.data.tutorLongitude,
        branch.latitude,
        branch.longitude
      )
    );

    if (calculatedDistanceMeters > radiusMeters) {
      return {
        ok: false,
        outOfRange: true,
        distanceMeters: calculatedDistanceMeters,
        radiusMeters,
        message: `Você parece estar a aproximadamente ${calculatedDistanceMeters}m da unidade (raio configurado: ${radiusMeters}m).`,
      };
    }

    confirmedViaGps = true;
  }

  const groups = new Map<
    string,
    { branchId: string; tutorId: string; dogIds: string[] }
  >();
  for (const d of presentDogs) {
    const key = `${d.branchId}:${d.tutorId}`;
    const g = groups.get(key) ?? {
      branchId: d.branchId,
      tutorId: d.tutorId,
      dogIds: [],
    };
    g.dogIds.push(d.dogId);
    groups.set(key, g);
  }

  for (const g of groups.values()) {
    const existing = await prisma.pickupNotice.findFirst({
      where: {
        tenantId: access.tenantId,
        branchId: g.branchId,
        tutorId: g.tutorId,
        dismissedAt: null,
        createdAt: { gte: startOfDay, lte: endOfDay },
      },
      orderBy: { createdAt: "desc" },
    });

    if (existing) {
      await prisma.pickupNotice.update({
        where: { id: existing.id },
        data: {
          dogIds: g.dogIds,
          arrivedAtGate: true,
          arrivedAtGateAt: now,
          viaGps: confirmedViaGps,
          arrivedSource: "TUTOR_APP",
        },
      });
    } else {
      await prisma.pickupNotice.create({
        data: {
          tenantId: access.tenantId,
          branchId: g.branchId,
          tutorId: g.tutorId,
          dogIds: g.dogIds,
          arrivedAtGate: true,
          arrivedAtGateAt: now,
          viaGps: confirmedViaGps,
          arrivedSource: "TUTOR_APP",
        },
      });
    }
  }

  revalidatePath("/tutor");
  revalidatePath("/dashboard/tv");
  revalidatePath("/dashboard/presenca");

  const dogNames = presentDogs.map((d) => d.dogName).join(" + ");
  return {
    ok: true,
    withinRadius: confirmedViaGps,
    distanceMeters: calculatedDistanceMeters,
    radiusMeters: confirmedViaGps ? radiusMeters : null,
    message: `Chegada confirmada na portaria às ${formatTimeSP(now)}! Nossa equipe já está preparando ${dogNames}.`,
  };
}

const requestBathSchema = z.object({
  dogId: z.string().min(1, "Selecione um cão."),
  scheduledDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida."),
  serviceType: z.string().trim().min(2, "Selecione o tipo de banho."),
  coatDetails: z.string().trim().max(500).optional(),
});

export async function requestBathFromTutorAction(
  payload: z.infer<typeof requestBathSchema>
): Promise<TutorPortalActionResult> {
  const access = await resolveVerifiedTutorAccess();
  if (!access) {
    return { ok: false, message: "Acesso restrito ao Portal do Tutor." };
  }

  const parsed = requestBathSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const verifiedDogs = await resolveVerifiedDogs(
    access.tenantId,
    access.allowedTutorIds,
    access.directTutorId,
    [parsed.data.dogId]
  );

  const dog = verifiedDogs[0];
  if (!dog) {
    return { ok: false, message: "Cão não vinculado ao seu perfil." };
  }

  await prisma.bathAppointment.create({
    data: {
      tenantId: access.tenantId,
      branchId: dog.branchId,
      dogId: dog.dogId,
      tutorId: dog.tutorId,
      scheduledDate: parsed.data.scheduledDate,
      scheduledTime: "A definir",
      serviceType: parsed.data.serviceType,
      coatDetails: parsed.data.coatDetails || null,
      price: 0,
      status: "REQUESTED",
    },
  });

  revalidatePath("/tutor");
  revalidatePath("/dashboard/pedidos");
  revalidatePath("/dashboard/banhos");
  revalidatePath("/dashboard", "layout");

  return {
    ok: true,
    message: `Solicitação de ${parsed.data.serviceType} para ${dog.dogName} enviada! A creche confirmará o horário em breve.`,
  };
}

const requestHotelSchema = z.object({
  dogIds: z
    .array(z.string().min(1))
    .min(1, "Selecione pelo menos um cão para reservar."),
  checkInDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de entrada."),
  checkOutDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de saída."),
  expectedCheckInTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Informe o horário previsto de entrada (HH:mm).")
    .default("09:00"),
  expectedCheckOutTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Informe o horário previsto de saída (HH:mm).")
    .default("09:00"),
  notes: z.string().trim().max(1000).optional(),
});

export async function requestHotelFromTutorAction(
  payload: z.infer<typeof requestHotelSchema>
): Promise<TutorPortalActionResult> {
  const access = await resolveVerifiedTutorAccess();
  if (!access) {
    return { ok: false, message: "Acesso restrito ao Portal do Tutor." };
  }

  const parsed = requestHotelSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  if (parsed.data.checkOutDate < parsed.data.checkInDate) {
    return {
      ok: false,
      message: "A data de saída deve ser igual ou posterior à data de entrada.",
    };
  }

  const expectedCheckInTime = normalizeTimeHHMM(
    parsed.data.expectedCheckInTime
  );
  const expectedCheckOutTime = normalizeTimeHHMM(
    parsed.data.expectedCheckOutTime
  );

  if (!expectedCheckInTime || !expectedCheckOutTime) {
    return {
      ok: false,
      message: "Horário previsto inválido. Use o formato HH:mm.",
    };
  }

  const verifiedDogs = await resolveVerifiedDogs(
    access.tenantId,
    access.allowedTutorIds,
    access.directTutorId,
    parsed.data.dogIds
  );

  if (verifiedDogs.length === 0) {
    return { ok: false, message: "Nenhum cão válido selecionado." };
  }

  const branchIds = Array.from(new Set(verifiedDogs.map((d) => d.branchId)));
  const tutorIds = Array.from(new Set(verifiedDogs.map((d) => d.tutorId)));
  const [branches, tutors] = await Promise.all([
    prisma.branch.findMany({
      where: { id: { in: branchIds }, tenantId: access.tenantId },
      select: {
        id: true,
        defaultHotelDailyRate: true,
        hotelExtraHourRate: true,
        hotelExtraHourToleranceMinutes: true,
      },
    }),
    prisma.tutor.findMany({
      where: { id: { in: tutorIds }, tenantId: access.tenantId },
      select: { id: true, exemptFromServiceFees: true },
    }),
  ]);

  const branchMap = new Map(branches.map((b) => [b.id, b]));
  const tutorMap = new Map(tutors.map((t) => [t.id, t]));

  const checkInAt = buildSaoPauloDateTime(
    parsed.data.checkInDate,
    expectedCheckInTime
  );
  const checkOutAt = buildSaoPauloDateTime(
    parsed.data.checkOutDate,
    expectedCheckOutTime
  );

  if (checkOutAt.getTime() <= checkInAt.getTime()) {
    return {
      ok: false,
      message: "A data e o horário de saída devem ser posteriores à entrada.",
    };
  }

  await prisma.$transaction(async (tx) => {
    for (const dog of verifiedDogs) {
      const branch = branchMap.get(dog.branchId);
      const tutor = tutorMap.get(dog.tutorId);
      const isExempt = Boolean(tutor?.exemptFromServiceFees);
      const dailyRate = isExempt
        ? 0
        : Number(branch?.defaultHotelDailyRate ?? 140);
      const extraHourRate = isExempt
        ? 0
        : (branch?.hotelExtraHourRate ?? 25);
      const toleranceMinutes = branch?.hotelExtraHourToleranceMinutes ?? 15;

      const billing = calculateHotelStayBilling({
        checkInDate: parsed.data.checkInDate,
        checkInTime: expectedCheckInTime,
        checkOutDate: parsed.data.checkOutDate,
        checkOutTime: expectedCheckOutTime,
        dailyRate,
        extraHourRate,
        toleranceMinutes,
      });

      await tx.hotelReservation.create({
        data: {
          tenantId: access.tenantId,
          branchId: dog.branchId,
          dogId: dog.dogId,
          tutorId: dog.tutorId,
          checkInDate: checkInAt,
          checkOutDate: checkOutAt,
          expectedCheckInTime,
          expectedCheckOutTime,
          estimatedDays: billing.ok ? billing.days : 1,
          estimatedExtraHours: billing.ok ? billing.extraHours : 0,
          dailyRate,
          extraHourRate,
          dailyCapApplied: billing.ok ? billing.dailyCapApplied : false,
          status: "PENDING",
          notes: parsed.data.notes || null,
        },
      });
    }
  });

  revalidatePath("/tutor");
  revalidatePath("/dashboard/pedidos");
  revalidatePath("/dashboard/presenca");
  revalidatePath("/dashboard", "layout");

  const names = verifiedDogs.map((d) => d.dogName).join(", ");
  return {
    ok: true,
    message: `Reserva de Hotel solicitada para ${names}! Aguardando aprovação da creche.`,
  };
}
