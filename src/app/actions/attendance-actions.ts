"use server";

import { revalidatePath } from "next/cache";
import { AttendanceModality, MedicationFormType } from "@prisma/client";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { canManageOperationsAdmin } from "@/lib/permissions";
import {
  buildSaoPauloDateTime,
  enumerateDateRange,
  formatDateBR,
  formatShortDateBR,
  getSaoPauloCurrentTimeString,
  getSaoPauloDayBounds,
  getSaoPauloMonthEnd,
  getSaoPauloTodayDateString,
  normalizeTimeHHMM,
  toSaoPauloDateString,
} from "@/lib/date";
import { Prisma } from "@prisma/client";
import { buildHotelItemsBreakdown } from "@/lib/finance-breakdown";
import { calculateHotelStayBilling } from "@/lib/hotel-pricing";
import { evaluateCheckoutLateFee } from "@/lib/late-fee";
import { formatCurrencyBRL, getSaoPauloCurrentMonthString } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_UPLOAD_MIMES,
  MAX_UPLOAD_BYTES,
  validateDataUrlUpload,
} from "@/lib/upload-security";

export interface AttendanceActionResult {
  ok: boolean;
  message: string;
  attendanceId?: string;
}

const medicationInputSchema = z.object({
  slotIndex: z.coerce.number().int().min(1).max(10).optional(),
  medicationName: z.string().trim(),
  timesPerDay: z.coerce.number().int().min(1).max(4),
  schedules: z.array(z.string().trim()),
  formType: z.nativeEnum(MedicationFormType),
  dosage: z.string().trim(),
});

const performCheckinSchema = z.object({
  dogId: z.string().min(1, "Selecione um cão para o check-in."),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.")
    .optional(),
  checkInTime: z.string().trim().optional(),
  modality: z.nativeEnum(AttendanceModality),
  belongings: z.array(z.string().trim()).default([]),
  belongingsNotes: z.string().trim().max(1000).optional(),
  tutorInstructions: z.string().trim().max(2000).optional(),
  emergencyName: z.string().trim().max(120).optional(),
  emergencyPhone: z.string().trim().max(40).optional(),
  prescriptionAttachmentUrl: z
    .string()
    .max(4_500_000, "Arquivo anexo excede o limite permitido.")
    .optional()
    .nullable(),
  prescriptionAttachmentName: z.string().trim().max(255).optional().nullable(),
  prescriptionAttachmentType: z
    .enum(["IMAGE", "DOCUMENT"])
    .optional()
    .nullable(),
  medications: z.array(medicationInputSchema).optional(),
  medication1: medicationInputSchema.optional().nullable(),
  medication2: medicationInputSchema.optional().nullable(),
});

interface NormalizedMedicationSlot {
  slotIndex: number;
  medicationName: string;
  timesPerDay: number;
  schedules: string[];
  formType: MedicationFormType;
  dosage: string;
}

function normalizeAndValidateMedicationSlot(
  slot: z.infer<typeof medicationInputSchema>,
  slotIndex: number,
  slotLabel: string
): { error: string } | { value: NormalizedMedicationSlot } {
  const medName = slot.medicationName.trim();
  if (!medName) {
    return { error: `Informe o nome do ${slotLabel}.` };
  }

  const timesPerDay = Number(slot.timesPerDay);
  if (!Number.isInteger(timesPerDay) || timesPerDay < 1 || timesPerDay > 4) {
    return {
      error: `Quantidade diária inválida para o ${slotLabel}.`,
    };
  }

  if (slot.schedules.length !== timesPerDay) {
    return {
      error: `Informe exatamente ${timesPerDay} horário(s) para o ${slotLabel}.`,
    };
  }

  const normalizedSchedules: string[] = [];
  for (let i = 0; i < slot.schedules.length; i += 1) {
    const normalized = normalizeTimeHHMM(slot.schedules[i]);
    if (!normalized) {
      return {
        error: `Preencha corretamente o Horário ${i + 1} do ${slotLabel}.`,
      };
    }
    normalizedSchedules.push(normalized);
  }

  const dosage = slot.dosage.trim();
  if (!dosage) {
    return { error: `Informe a dosagem do ${slotLabel}.` };
  }

  return {
    value: {
      slotIndex: slot.slotIndex ?? slotIndex,
      medicationName: medName,
      timesPerDay,
      schedules: normalizedSchedules,
      formType: slot.formType,
      dosage,
    },
  };
}

function resolveStayDoseDates(
  baseDate: string,
  modality: AttendanceModality,
  hotelReservation: { checkInDate: Date; checkOutDate: Date } | null
): string[] {
  if (modality === "HOTEL" && hotelReservation) {
    const resStart = toSaoPauloDateString(hotelReservation.checkInDate);
    const resEnd = toSaoPauloDateString(hotelReservation.checkOutDate);
    const effectiveStart = resStart > baseDate ? resStart : baseDate;
    return enumerateDateRange(effectiveStart, resEnd);
  }
  return [baseDate];
}

export async function performCheckinAction(
  payload: z.infer<typeof performCheckinSchema>
): Promise<AttendanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR") {
    return { ok: false, message: "Sem permissão para registrar check-in." };
  }

  const parsed = performCheckinSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados do check-in inválidos.",
    };
  }

  const data = parsed.data;
  const { tenantId, branchId } = ctx;

  const attachmentCheck = validateDataUrlUpload(data.prescriptionAttachmentUrl, {
    allowedMimes: ALLOWED_UPLOAD_MIMES,
    maxBytes: MAX_UPLOAD_BYTES,
    allowHttps: false,
  });
  if (!attachmentCheck.ok) {
    return { ok: false, message: attachmentCheck.message };
  }
  const safeAttachmentUrl = attachmentCheck.value;
  const safeAttachmentType = safeAttachmentUrl
    ? attachmentCheck.mime === "application/pdf"
      ? "DOCUMENT"
      : "IMAGE"
    : null;
  const safeAttachmentName = safeAttachmentUrl
    ? data.prescriptionAttachmentName || null
    : null;
  const date = data.date || getSaoPauloTodayDateString();
  const normalizedCheckInTime =
    normalizeTimeHHMM(data.checkInTime) ?? getSaoPauloCurrentTimeString();
  const checkInAt = buildSaoPauloDateTime(date, normalizedCheckInTime);

  // Coleta medicações tanto do array `medications` quanto de `medication1`/`medication2`
  const rawMedSlots: z.infer<typeof medicationInputSchema>[] = [];
  if (data.medications && data.medications.length > 0) {
    for (const item of data.medications) {
      rawMedSlots.push(item);
    }
  } else {
    if (data.medication1) {
      rawMedSlots.push({ ...data.medication1, slotIndex: 1 });
    }
    if (data.medication2 && data.medication2.medicationName.trim().length > 0) {
      rawMedSlots.push({ ...data.medication2, slotIndex: 2 });
    }
  }

  const hasMedicationsChip = data.belongings.includes("Medicamentos");
  const hasAnyMedicationInput = rawMedSlots.some(
    (m) => m.medicationName.trim().length > 0 || m.dosage.trim().length > 0
  );

  const normalizedMeds: NormalizedMedicationSlot[] = [];

  if (hasMedicationsChip || hasAnyMedicationInput) {
    if (rawMedSlots.length === 0) {
      return {
        ok: false,
        message: "Preencha os dados do Remédio 1 ao marcar Medicamentos.",
      };
    }

    for (let i = 0; i < rawMedSlots.length; i += 1) {
      const raw = rawMedSlots[i];
      // Slot 1 é obrigatório se Medicamentos foi marcado; slots extras só validam se houver nome preenchido (ou se vieram no array)
      const isOptionalSecondary =
        i > 0 && raw.medicationName.trim().length === 0 && !raw.dosage.trim();
      if (isOptionalSecondary) continue;

      const slotNumber = raw.slotIndex ?? i + 1;
      const result = normalizeAndValidateMedicationSlot(
        raw,
        slotNumber,
        `Remédio ${slotNumber}`
      );
      if ("error" in result) {
        return { ok: false, message: result.error };
      }
      normalizedMeds.push(result.value);
    }

    if (normalizedMeds.length === 0) {
      return {
        ok: false,
        message: "Preencha os dados do Remédio 1 ao marcar Medicamentos.",
      };
    }
  }

  const finalBelongings = Array.from(
    new Set([
      ...data.belongings.map((b) => b.trim()).filter(Boolean),
      ...(normalizedMeds.length > 0 ? ["Medicamentos"] : []),
    ])
  );

  const dog = await prisma.dog.findFirst({
    where: {
      id: data.dogId,
      tenantId,
      branchId,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      hasBreakfast: true,
      hasLunch: true,
      hasDinner: true,
    },
  });

  if (!dog) {
    return {
      ok: false,
      message: "Cão não encontrado ou inativo nesta filial.",
    };
  }

  // Busca atendimento ativo/esperado/ausente do dia (nunca pega um CHECKED_OUT anterior)
  const existingAttendance = await prisma.attendance.findFirst({
    where: {
      tenantId,
      branchId,
      dogId: dog.id,
      date,
      status: { in: ["PRESENT", "EXPECTED", "ABSENT"] },
    },
    orderBy: { checkInAt: "desc" },
  });

  const { startOfDay, endOfDay } = getSaoPauloDayBounds(date);
  const hotelReservation = await prisma.hotelReservation.findFirst({
    where: {
      tenantId,
      branchId,
      dogId: dog.id,
      status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
      checkInDate: { lte: endOfDay },
      checkOutDate: { gte: startOfDay },
    },
    orderBy: { checkInDate: "asc" },
  });

  const breakfastEnabled =
    data.modality === "HOTEL" ? true : dog.hasBreakfast;
  const lunchEnabled = data.modality === "HOTEL" ? true : dog.hasLunch;
  const dinnerEnabled = data.modality === "HOTEL" ? true : dog.hasDinner;

  const doseDates = resolveStayDoseDates(date, data.modality, hotelReservation);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const attendancePayload = {
        modality: data.modality,
        status: "PRESENT" as const,
        checkInAt,
        checkOutAt: null,
        belongings: finalBelongings,
        belongingsNotes: data.belongingsNotes || null,
        tutorInstructions: data.tutorInstructions || null,
        emergencyName: data.emergencyName || null,
        emergencyPhone: data.emergencyPhone || null,
        prescriptionAttachmentUrl: safeAttachmentUrl,
        prescriptionAttachmentName: safeAttachmentName,
        prescriptionAttachmentType: safeAttachmentType,
        breakfastEnabled,
        lunchEnabled,
        dinnerEnabled,
        checkoutBelongingsConfirmed: false,
        checkoutConfirmedByName: null,
        checkoutConfirmedAt: null,
      };

      const attendance = existingAttendance
        ? await tx.attendance.update({
            where: { id: existingAttendance.id },
            data: attendancePayload,
          })
        : await tx.attendance.create({
            data: {
              tenantId,
              branchId,
              dogId: dog.id,
              date,
              ...attendancePayload,
            },
          });

      // Limpa medicações antigas desta attendanceId antes de gravar as atuais
      await tx.stayMedicationItem.deleteMany({
        where: {
          tenantId,
          branchId,
          attendanceId: attendance.id,
        },
      });

      for (const med of normalizedMeds) {
        const createdItem = await tx.stayMedicationItem.create({
          data: {
            tenantId,
            branchId,
            attendanceId: attendance.id,
            dogId: dog.id,
            slotIndex: med.slotIndex,
            medicationName: med.medicationName,
            timesPerDay: med.timesPerDay,
            schedules: med.schedules,
            formType: med.formType,
            dosage: med.dosage,
          },
        });

        const doseLogRows = doseDates.flatMap((d) =>
          med.schedules.map((scheduledTime) => ({
            tenantId,
            branchId,
            medicationItemId: createdItem.id,
            attendanceId: attendance.id,
            dogId: dog.id,
            scheduledDate: d,
            scheduledTime,
            scheduledDateTime: buildSaoPauloDateTime(d, scheduledTime),
          }))
        );

        if (doseLogRows.length > 0) {
          await tx.stayMedicationDoseLog.createMany({
            data: doseLogRows,
            skipDuplicates: true,
          });
        }
      }

      if (
        data.modality === "HOTEL" &&
        hotelReservation &&
        hotelReservation.status !== "CHECKED_IN"
      ) {
        await tx.hotelReservation.update({
          where: { id: hotelReservation.id },
          data: { status: "CHECKED_IN" },
        });
      }

      return attendance;
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/presenca");
    revalidatePath("/dashboard/checkin");
    revalidatePath("/dashboard/checkout");
    revalidatePath("/dashboard/diario");
    revalidatePath("/dashboard/alimentacao");
    revalidatePath("/dashboard/medicacao");
    revalidatePath("/tutor");

    return {
      ok: true,
      message: existingAttendance?.status === "PRESENT"
        ? `Check-in de ${dog.name} atualizado com sucesso!`
        : `Check-in de ${dog.name} registrado com sucesso!`,
      attendanceId: result.id,
    };
  } catch (err) {
    console.error("Erro ao salvar check-in:", err);
    return {
      ok: false,
      message:
        "Erro ao salvar check-in e medicações no banco de dados. Verifique os dados e tente novamente.",
    };
  }
}

const addMedicationSchema = z.object({
  attendanceId: z.string().min(1),
  medicationName: z.string().trim(),
  timesPerDay: z.coerce.number().int().min(1).max(4),
  schedules: z.array(z.string().trim()),
  formType: z.nativeEnum(MedicationFormType),
  dosage: z.string().trim(),
});

export async function addMedicationToAttendanceAction(
  payload: z.infer<typeof addMedicationSchema>
): Promise<AttendanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR") {
    return { ok: false, message: "Sem permissão para adicionar medicações." };
  }

  const parsed = addMedicationSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Dados da medicação inválidos.",
    };
  }

  const { tenantId, branchId } = ctx;
  const { attendanceId } = parsed.data;

  const attendance = await prisma.attendance.findFirst({
    where: {
      id: attendanceId,
      tenantId,
      branchId,
    },
    include: {
      medicationItems: {
        select: { slotIndex: true },
        orderBy: { slotIndex: "desc" },
      },
    },
  });

  if (!attendance) {
    return { ok: false, message: "Ficha de presença não encontrada." };
  }

  if (attendance.status !== "PRESENT") {
    return {
      ok: false,
      message: "Só é possível adicionar medicação em estadias ativas (PRESENT).",
    };
  }

  const nextSlotIndex = (attendance.medicationItems[0]?.slotIndex ?? 0) + 1;
  const validation = normalizeAndValidateMedicationSlot(
    parsed.data,
    nextSlotIndex,
    "Medicação"
  );
  if ("error" in validation) {
    return { ok: false, message: validation.error };
  }
  const med = validation.value;

  const todaySP = getSaoPauloTodayDateString();
  const baseDate = attendance.date > todaySP ? attendance.date : todaySP;
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(baseDate);

  const hotelReservation =
    attendance.modality === "HOTEL"
      ? await prisma.hotelReservation.findFirst({
          where: {
            tenantId,
            branchId,
            dogId: attendance.dogId,
            status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
            checkInDate: { lte: endOfDay },
            checkOutDate: { gte: startOfDay },
          },
          orderBy: { checkInDate: "asc" },
          select: { checkInDate: true, checkOutDate: true },
        })
      : null;

  const doseDates = resolveStayDoseDates(
    baseDate,
    attendance.modality,
    hotelReservation
  );

  try {
    await prisma.$transaction(async (tx) => {
      const updatedBelongings = attendance.belongings.includes("Medicamentos")
        ? attendance.belongings
        : [...attendance.belongings, "Medicamentos"];

      if (updatedBelongings.length !== attendance.belongings.length) {
        await tx.attendance.update({
          where: { id: attendance.id },
          data: { belongings: updatedBelongings },
        });
      }

      const createdItem = await tx.stayMedicationItem.create({
        data: {
          tenantId,
          branchId,
          attendanceId: attendance.id,
          dogId: attendance.dogId,
          slotIndex: nextSlotIndex,
          medicationName: med.medicationName,
          timesPerDay: med.timesPerDay,
          schedules: med.schedules,
          formType: med.formType,
          dosage: med.dosage,
        },
      });

      const doseLogRows = doseDates.flatMap((d) =>
        med.schedules.map((scheduledTime) => ({
          tenantId,
          branchId,
          medicationItemId: createdItem.id,
          attendanceId: attendance.id,
          dogId: attendance.dogId,
          scheduledDate: d,
          scheduledTime,
          scheduledDateTime: buildSaoPauloDateTime(d, scheduledTime),
        }))
      );

      if (doseLogRows.length > 0) {
        await tx.stayMedicationDoseLog.createMany({
          data: doseLogRows,
          skipDuplicates: true,
        });
      }
    });

    revalidatePath("/dashboard/presenca");
    revalidatePath("/dashboard/checkout");
    revalidatePath("/dashboard/medicacao");
    revalidatePath("/tutor");

    return {
      ok: true,
      message: `Medicação "${med.medicationName}" adicionada com sucesso!`,
      attendanceId: attendance.id,
    };
  } catch (err) {
    console.error("Erro ao adicionar medicação:", err);
    return {
      ok: false,
      message: "Não foi possível salvar a medicação. Tente novamente.",
    };
  }
}

const markAbsentSchema = z.object({
  dogId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  modality: z.nativeEnum(AttendanceModality).optional(),
  grantReplacement: z.boolean().default(false),
  absenceReason: z.string().trim().max(500).optional(),
});

export async function markAbsentAction(
  payload: z.infer<typeof markAbsentSchema>
): Promise<AttendanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR") {
    return { ok: false, message: "Sem permissão para registrar falta." };
  }

  const parsed = markAbsentSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, message: "Dados inválidos para registrar falta." };
  }

  const { dogId, date, modality, grantReplacement } = parsed.data;
  const absenceReason = parsed.data.absenceReason?.trim() || null;
  const { tenantId, branchId } = ctx;

  if (grantReplacement && !canManageOperationsAdmin(ctx)) {
    return {
      ok: false,
      message: "Apenas Coordenação/Admin pode conceder crédito de reposição.",
    };
  }

  if (grantReplacement && (!absenceReason || absenceReason.length < 3)) {
    return {
      ok: false,
      message: "Informe o motivo da falta justificável (mínimo 3 caracteres).",
    };
  }

  const dog = await prisma.dog.findFirst({
    where: { id: dogId, tenantId, branchId, isActive: true },
    select: {
      id: true,
      name: true,
      tutorLinks: {
        select: { tutorId: true },
        orderBy: [{ isPrimary: "desc" }],
        take: 1,
      },
    },
  });
  if (!dog) {
    return { ok: false, message: "Cão não encontrado nesta filial." };
  }

  const primaryTutorId = dog.tutorLinks[0]?.tutorId ?? null;
  if (grantReplacement && !primaryTutorId) {
    return {
      ok: false,
      message: "Cão sem tutor principal vinculado para receber o crédito.",
    };
  }

  const existing = await prisma.attendance.findFirst({
    where: { tenantId, branchId, dogId, date },
    include: {
      replacementCredit: {
        select: { id: true, status: true },
      },
    },
    orderBy: { checkInAt: "desc" },
  });

  if (
    existing &&
    (existing.status === "PRESENT" || existing.status === "CHECKED_OUT")
  ) {
    return {
      ok: false,
      message: `${dog.name} já possui entrada registrada nesta data.`,
    };
  }

  if (
    existing?.replacementCredit &&
    existing.replacementCredit.status !== "AVAILABLE"
  ) {
    return {
      ok: false,
      message:
        "Não é possível alterar esta falta pois o crédito de reposição já foi reservado ou utilizado.",
    };
  }

  const referenceMonth = date.slice(0, 7);
  const { lastDateStr, expiresAt } = getSaoPauloMonthEnd(referenceMonth);

  try {
    await prisma.$transaction(async (tx) => {
      const attendance = existing
        ? await tx.attendance.update({
            where: { id: existing.id },
            data: {
              status: "ABSENT",
              absenceJustified: grantReplacement,
              absenceReason,
              replacementGranted: grantReplacement,
            },
          })
        : await tx.attendance.create({
            data: {
              tenantId,
              branchId,
              dogId,
              date,
              modality: modality ?? "DAYCARE",
              status: "ABSENT",
              absenceJustified: grantReplacement,
              absenceReason,
              replacementGranted: grantReplacement,
            },
          });

      if (grantReplacement && primaryTutorId) {
        if (existing?.replacementCredit) {
          await tx.replacementCredit.update({
            where: { id: existing.replacementCredit.id },
            data: {
              reason: absenceReason,
              grantedByUserId: ctx.userId,
              expiresAt,
              referenceMonth,
            },
          });
        } else {
          await tx.replacementCredit.create({
            data: {
              tenantId,
              branchId,
              dogId,
              tutorId: primaryTutorId,
              sourceAttendanceId: attendance.id,
              referenceMonth,
              expiresAt,
              reason: absenceReason,
              status: "AVAILABLE",
              grantedByUserId: ctx.userId,
            },
          });

          await tx.message.create({
            data: {
              tenantId,
              branchId,
              channel: "TUTOR_DIRECT",
              tutorId: primaryTutorId,
              senderUserId: ctx.userId,
              senderName: ctx.name,
              content: `Falta de ${dog.name} em ${formatShortDateBR(date)} registrada como justificável. Você ganhou 1 crédito de reposição válido até ${formatDateBR(lastDateStr)} — solicite a data diretamente no seu Portal do Tutor.`,
              readByStaffAt: new Date(),
              readByTutorAt: null,
            },
          });
        }
      } else if (!grantReplacement && existing?.replacementCredit) {
        await tx.replacementCredit.delete({
          where: { id: existing.replacementCredit.id },
        });
      }
    });
  } catch (err) {
    console.error("Erro ao registrar falta:", err);
    return {
      ok: false,
      message: "Não foi possível registrar a falta. Tente novamente.",
    };
  }

  revalidatePath("/dashboard/presenca");
  revalidatePath("/dashboard/checkin");
  revalidatePath("/dashboard/mensagens");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: grantReplacement
      ? `Falta justificável registrada para ${dog.name} com 1 crédito de reposição.`
      : `Falta registrada para ${dog.name}.`,
  };
}

const performCheckoutSchema = z.object({
  attendanceId: z.string().min(1),
  agreeConfirmed: z.literal(true, {
    error: "Marque o De Acordo para confirmar o check-out.",
  }),
  adaptationReport: z.string().trim().max(3000).optional(),
  waiveLateFee: z.boolean().optional(),
  waiveHotelExtraHours: z.boolean().optional(),
});

export async function performCheckoutAction(
  payload: z.infer<typeof performCheckoutSchema>
): Promise<AttendanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR") {
    return { ok: false, message: "Sem permissão para realizar check-out." };
  }

  const parsed = performCheckoutSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Confirme o de acordo.",
    };
  }

  const { attendanceId, adaptationReport } = parsed.data;
  const { tenantId, branchId } = ctx;

  const attendance = await prisma.attendance.findFirst({
    where: {
      id: attendanceId,
      tenantId,
      branchId,
    },
    include: {
      dog: { select: { id: true, name: true } },
    },
  });

  if (!attendance) {
    return { ok: false, message: "Registro de presença não encontrado." };
  }

  if (attendance.status !== "PRESENT" || !attendance.checkInAt) {
    return {
      ok: false,
      message:
        "Não é possível realizar check-out de um cão que ainda não fez check-in.",
    };
  }

  if (attendance.checkOutAt) {
    return {
      ok: false,
      message: "Este cão já realizou check-out.",
    };
  }

  if (
    attendance.modality === "ADAPTATION" &&
    (!adaptationReport || adaptationReport.trim().length < 5)
  ) {
    return {
      ok: false,
      message:
        "Preencha o Relatório Comportamental da Adaptação antes de concluir a saída.",
    };
  }

  const now = new Date();
  const canWaive =
    Boolean(parsed.data.waiveLateFee) && canManageOperationsAdmin(ctx);
  const canWaiveHotelExtra =
    Boolean(parsed.data.waiveHotelExtraHours) &&
    canManageOperationsAdmin(ctx);
  const lateEval = await evaluateCheckoutLateFee({
    tenantId,
    branchId,
    dogId: attendance.dogId,
    now,
  });
  const shouldChargeLateFee =
    !canWaive &&
    lateEval.finalAmount > 0 &&
    Boolean(lateEval.primaryTutorId);

  let hotelBilledDays: number | null = null;
  let hotelExtraHours = 0;
  let hotelExtraHoursFee = 0;
  let hotelExtraHoursWaived = false;
  let hotelTotalAmount = 0;
  let hotelDailyRate = 0;
  let hotelPrimaryTutorId: string | null = null;
  let hotelIsExempt = false;

  if (attendance.modality === "HOTEL") {
    const [branch, reservation, tutorLink] = await Promise.all([
      prisma.branch.findFirst({
        where: { id: branchId, tenantId },
        select: {
          defaultHotelDailyRate: true,
          hotelExtraHourRate: true,
          hotelExtraHourToleranceMinutes: true,
        },
      }),
      prisma.hotelReservation.findFirst({
        where: {
          tenantId,
          branchId,
          dogId: attendance.dogId,
          status: { in: ["CHECKED_IN", "CONFIRMED"] },
        },
        orderBy: { checkInDate: "desc" },
        select: { dailyRate: true, extraHourRate: true, tutorId: true },
      }),
      prisma.dogTutorLink.findFirst({
        where: { tenantId, dogId: attendance.dogId },
        orderBy: [{ isPrimary: "desc" }],
        select: {
          tutorId: true,
          tutor: { select: { exemptFromServiceFees: true } },
        },
      }),
    ]);

    hotelPrimaryTutorId = reservation?.tutorId ?? tutorLink?.tutorId ?? null;
    hotelIsExempt = Boolean(tutorLink?.tutor.exemptFromServiceFees);
    hotelDailyRate = hotelIsExempt
      ? 0
      : Number(reservation?.dailyRate ?? branch?.defaultHotelDailyRate ?? 140);
    const effectiveExtraHourRate = hotelIsExempt
      ? 0
      : Number(reservation?.extraHourRate ?? branch?.hotelExtraHourRate ?? 25);
    const toleranceMinutes = branch?.hotelExtraHourToleranceMinutes ?? 15;

    const billing = calculateHotelStayBilling({
      startDateTime: attendance.checkInAt,
      endDateTime: now,
      dailyRate: hotelDailyRate,
      extraHourRate: effectiveExtraHourRate,
      toleranceMinutes,
    });

    if (billing.ok) {
      hotelBilledDays = billing.days;
      hotelExtraHours = billing.extraHours;
      hotelExtraHoursWaived =
        billing.extraHours > 0 && canWaiveHotelExtra;
      hotelExtraHoursFee = hotelExtraHoursWaived ? 0 : billing.extraHoursTotal;
      hotelTotalAmount = hotelExtraHoursWaived
        ? billing.daysTotal
        : billing.grandTotal;
    } else {
      hotelBilledDays = 1;
      hotelTotalAmount = hotelDailyRate;
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.attendance.update({
      where: { id: attendance.id },
      data: {
        status: "CHECKED_OUT",
        checkOutAt: now,
        checkoutBelongingsConfirmed: true,
        checkoutConfirmedByName: ctx.name,
        checkoutConfirmedAt: now,
        adaptationReport:
          attendance.modality === "ADAPTATION"
            ? adaptationReport?.trim() || null
            : attendance.adaptationReport,
        ...(attendance.modality === "HOTEL"
          ? {
              hotelBilledDays,
              hotelExtraHours,
              hotelExtraHoursFee,
              hotelExtraHoursWaived,
            }
          : {}),
      },
    });

    if (
      attendance.modality === "HOTEL" &&
      hotelPrimaryTutorId &&
      hotelBilledDays !== null &&
      (hotelTotalAmount > 0 || hotelIsExempt)
    ) {
      const breakdown = buildHotelItemsBreakdown({
        dogName: attendance.dog.name,
        billedDays: hotelBilledDays,
        dailyRate: hotelDailyRate,
        extraHours: hotelExtraHours,
        extraHoursFee: hotelExtraHoursFee,
        extraHoursWaived: hotelExtraHoursWaived,
        exemptFromServiceFees: hotelIsExempt,
      });

      await tx.ledgerEntry.create({
        data: {
          tenantId,
          branchId,
          tutorId: hotelPrimaryTutorId,
          dogId: attendance.dogId,
          category: "HOTEL",
          description: `Hospedagem Hotel (${attendance.dog.name} — ${hotelBilledDays} diária${hotelBilledDays === 1 ? "" : "s"}${
            hotelExtraHours > 0 && !hotelExtraHoursWaived && hotelExtraHoursFee > 0
              ? ` + ${hotelExtraHours}h adicionais`
              : ""
          })`,
          amount: hotelTotalAmount,
          referenceMonth: getSaoPauloCurrentMonthString(now),
          status: hotelIsExempt ? "EXEMPT" : "OPEN",
          itemsBreakdown: breakdown as unknown as Prisma.InputJsonValue,
        },
      });
    }

    if (shouldChargeLateFee && lateEval.primaryTutorId) {
      await tx.ledgerEntry.create({
        data: {
          tenantId,
          branchId,
          tutorId: lateEval.primaryTutorId,
          dogId: attendance.dogId,
          category: "LATE_FEE",
          description: `Taxa de atraso pós-fechamento (${attendance.dog.name} — ${lateEval.lateMinutes} min após ${lateEval.closingTime})`,
          amount: lateEval.finalAmount,
          referenceMonth: getSaoPauloCurrentMonthString(now),
          status: "OPEN",
        },
      });
    }

    if (attendance.modality === "HOTEL") {
      await tx.hotelReservation.updateMany({
        where: {
          tenantId,
          branchId,
          dogId: attendance.dogId,
          status: "CHECKED_IN",
        },
        data: {
          status: "COMPLETED",
        },
      });
    }

    // Auto-dispensa avisos de portaria caso todos os cães do aviso já tenham saído
    const activeNotices = await tx.pickupNotice.findMany({
      where: {
        tenantId,
        branchId,
        dismissedAt: null,
        dogIds: { has: attendance.dogId },
      },
      select: { id: true, dogIds: true },
    });

    for (const notice of activeNotices) {
      const stillPresentCount = await tx.attendance.count({
        where: {
          tenantId,
          branchId,
          dogId: { in: notice.dogIds },
          status: "PRESENT",
        },
      });
      if (stillPresentCount === 0) {
        await tx.pickupNotice.update({
          where: { id: notice.id },
          data: { dismissedAt: now },
        });
      }
    }
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/presenca");
  revalidatePath("/dashboard/checkout");
  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard/tv");
  revalidatePath("/tutor");

  const lateFeeMsg = shouldChargeLateFee
    ? ` Taxa de atraso de ${formatCurrencyBRL(lateEval.finalAmount)} lançada em aberto.`
    : lateEval.waivedByGateArrival
      ? " Taxa de atraso abonada (chegada na portaria no horário)."
      : canWaive && lateEval.finalAmount > 0
        ? " Taxa de atraso abonada pelo gestor."
        : "";

  return {
    ok: true,
    message: `Check-out de ${attendance.dog.name} concluído e conferido por ${ctx.name}.${lateFeeMsg}`,
    attendanceId: attendance.id,
  };
}

export async function closeStaleDaycareAttendanceAction(
  attendanceId: string
): Promise<AttendanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (ctx.role === "TUTOR") {
    return { ok: false, message: "Sem permissão para regularizar pendências." };
  }

  const todaySP = getSaoPauloTodayDateString();
  const attendance = await prisma.attendance.findFirst({
    where: {
      id: attendanceId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      modality: { not: "HOTEL" },
      date: { lt: todaySP },
      status: "PRESENT",
      checkInAt: { not: null },
      checkOutAt: null,
    },
    select: {
      id: true,
      date: true,
      dog: { select: { name: true } },
    },
  });

  if (!attendance) {
    return {
      ok: false,
      message: "Pendência de check-out não encontrada ou já regularizada.",
    };
  }

  const now = new Date();
  await prisma.attendance.update({
    where: { id: attendance.id },
    data: {
      status: "CHECKED_OUT",
      checkOutAt: now,
      checkoutBelongingsConfirmed: true,
      checkoutConfirmedByName: ctx.name,
      checkoutConfirmedAt: now,
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/checkout");
  revalidatePath("/dashboard/presenca");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `Pendência de ${attendance.dog.name} regularizada com sucesso.`,
    attendanceId: attendance.id,
  };
}
