"use server";

import { revalidatePath } from "next/cache";
import { AttendanceModality, MedicationFormType } from "@prisma/client";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import {
  buildSaoPauloDateTime,
  enumerateDateRange,
  getSaoPauloCurrentTimeString,
  getSaoPauloDayBounds,
  getSaoPauloTodayDateString,
  toSaoPauloDateString,
} from "@/lib/date";
import { prisma } from "@/lib/prisma";

export interface AttendanceActionResult {
  ok: boolean;
  message: string;
  attendanceId?: string;
}

const medicationInputSchema = z.object({
  medicationName: z.string().trim(),
  timesPerDay: z.number().int().min(1).max(4),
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
  checkInTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Horário de entrada inválido.")
    .optional(),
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
  medication1: medicationInputSchema.optional().nullable(),
  medication2: medicationInputSchema.optional().nullable(),
});

function validateMedicationSlot(
  slot: z.infer<typeof medicationInputSchema>,
  slotLabel: string
): string | null {
  if (!slot.medicationName.trim()) {
    return `Informe o nome do ${slotLabel}.`;
  }
  if (slot.schedules.length !== slot.timesPerDay) {
    return `Informe exatamente ${slot.timesPerDay} horário(s) para o ${slotLabel}.`;
  }
  const timeRegex = /^\d{2}:\d{2}$/;
  for (let i = 0; i < slot.schedules.length; i += 1) {
    if (!timeRegex.test(slot.schedules[i])) {
      return `Preencha corretamente o Horário ${i + 1} do ${slotLabel}.`;
    }
  }
  if (!slot.dosage.trim()) {
    return `Informe a dosagem do ${slotLabel}.`;
  }
  return null;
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
  const date = data.date || getSaoPauloTodayDateString();
  const checkInTime = data.checkInTime || getSaoPauloCurrentTimeString();
  const checkInAt = buildSaoPauloDateTime(date, checkInTime);

  const hasMedications = data.belongings.includes("Medicamentos");
  const normalizedMed1 =
    hasMedications && data.medication1 ? data.medication1 : null;
  const normalizedMed2 =
    hasMedications &&
    data.medication2 &&
    data.medication2.medicationName.trim().length > 0
      ? data.medication2
      : null;

  if (hasMedications) {
    if (!normalizedMed1) {
      return {
        ok: false,
        message: "Preencha os dados do Remédio 1 ao marcar Medicamentos.",
      };
    }
    const err1 = validateMedicationSlot(normalizedMed1, "Remédio 1");
    if (err1) {
      return { ok: false, message: err1 };
    }
    if (normalizedMed2) {
      const err2 = validateMedicationSlot(normalizedMed2, "Remédio 2");
      if (err2) {
        return { ok: false, message: err2 };
      }
    }
  }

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

  const existingAttendance = await prisma.attendance.findFirst({
    where: {
      tenantId,
      branchId,
      dogId: dog.id,
      date,
    },
    orderBy: { id: "desc" },
  });

  if (existingAttendance && existingAttendance.status === "PRESENT") {
    return {
      ok: false,
      message: `${dog.name} já possui check-in em aberto para esta data.`,
      attendanceId: existingAttendance.id,
    };
  }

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

  let doseDates = [date];
  if (data.modality === "HOTEL" && hotelReservation) {
    const resStart = toSaoPauloDateString(hotelReservation.checkInDate);
    const resEnd = toSaoPauloDateString(hotelReservation.checkOutDate);
    const effectiveStart = resStart > date ? resStart : date;
    doseDates = enumerateDateRange(effectiveStart, resEnd);
  }

  const result = await prisma.$transaction(async (tx) => {
    const attendancePayload = {
      modality: data.modality,
      status: "PRESENT" as const,
      checkInAt,
      checkOutAt: null,
      belongings: data.belongings,
      belongingsNotes: data.belongingsNotes || null,
      tutorInstructions: data.tutorInstructions || null,
      emergencyName: data.emergencyName || null,
      emergencyPhone: data.emergencyPhone || null,
      prescriptionAttachmentUrl: data.prescriptionAttachmentUrl || null,
      prescriptionAttachmentName: data.prescriptionAttachmentName || null,
      prescriptionAttachmentType: data.prescriptionAttachmentType || null,
      breakfastEnabled,
      lunchEnabled,
      dinnerEnabled,
      checkoutBelongingsConfirmed: false,
      checkoutConfirmedByName: null,
      checkoutConfirmedAt: null,
    };

    const attendance =
      existingAttendance &&
      (existingAttendance.status === "EXPECTED" ||
        existingAttendance.status === "ABSENT")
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

    // Limpa eventuais medicações anteriores se estava reutilizando EXPECTED/ABSENT
    await tx.stayMedicationItem.deleteMany({
      where: {
        tenantId,
        branchId,
        attendanceId: attendance.id,
      },
    });

    const medsToCreate = [
      normalizedMed1 ? { slotIndex: 1, ...normalizedMed1 } : null,
      normalizedMed2 ? { slotIndex: 2, ...normalizedMed2 } : null,
    ].filter((m): m is NonNullable<typeof m> => Boolean(m));

    for (const med of medsToCreate) {
      const createdItem = await tx.stayMedicationItem.create({
        data: {
          tenantId,
          branchId,
          attendanceId: attendance.id,
          dogId: dog.id,
          slotIndex: med.slotIndex,
          medicationName: med.medicationName.trim(),
          timesPerDay: med.timesPerDay,
          schedules: med.schedules,
          formType: med.formType,
          dosage: med.dosage.trim(),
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
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `Check-in de ${dog.name} registrado com sucesso!`,
    attendanceId: result.id,
  };
}

const markAbsentSchema = z.object({
  dogId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  modality: z.nativeEnum(AttendanceModality).optional(),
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

  const { dogId, date, modality } = parsed.data;
  const { tenantId, branchId } = ctx;

  const dog = await prisma.dog.findFirst({
    where: { id: dogId, tenantId, branchId, isActive: true },
    select: { id: true, name: true },
  });
  if (!dog) {
    return { ok: false, message: "Cão não encontrado nesta filial." };
  }

  const existing = await prisma.attendance.findFirst({
    where: { tenantId, branchId, dogId, date },
    orderBy: { id: "desc" },
  });

  if (existing && (existing.status === "PRESENT" || existing.status === "CHECKED_OUT")) {
    return {
      ok: false,
      message: `${dog.name} já possui entrada registrada nesta data.`,
    };
  }

  if (existing) {
    await prisma.attendance.update({
      where: { id: existing.id },
      data: { status: "ABSENT" },
    });
  } else {
    await prisma.attendance.create({
      data: {
        tenantId,
        branchId,
        dogId,
        date,
        modality: modality ?? "DAYCARE",
        status: "ABSENT",
      },
    });
  }

  revalidatePath("/dashboard/presenca");
  revalidatePath("/dashboard/checkin");

  return {
    ok: true,
    message: `Falta registrada para ${dog.name}.`,
  };
}

const performCheckoutSchema = z.object({
  attendanceId: z.string().min(1),
  agreeConfirmed: z.literal(true, {
    error: "Marque o De Acordo para confirmar o check-out.",
  }),
  adaptationReport: z.string().trim().max(3000).optional(),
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

  if (attendance.status !== "PRESENT") {
    return {
      ok: false,
      message: "Este cão não está com check-in em andamento.",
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
      },
    });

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
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/presenca");
  revalidatePath("/dashboard/checkout");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `Check-out de ${attendance.dog.name} concluído e conferido por ${ctx.name}.`,
    attendanceId: attendance.id,
  };
}
