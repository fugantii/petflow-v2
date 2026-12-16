"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import {
  DIARY_BEHAVIOR_OPTIONS,
  canAccessCareTabs,
  type MealSlotKey,
} from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_IMAGE_MIMES,
  MAX_UPLOAD_BYTES,
  validateDataUrlUpload,
} from "@/lib/upload-security";

export interface DiaryActionResult {
  ok: boolean;
  message: string;
}

const VALID_MEAL_STATUS = new Set(["COMEU_TUDO", "METADE", "RECUSOU"]);
const VALID_STOOL_STATUS = new Set([
  "NORMAL",
  "MOLE",
  "DIARREIA",
  "NAO_EVACUOU",
]);
const VALID_BEHAVIORS = new Set<string>(DIARY_BEHAVIOR_OPTIONS);

const saveDiarySchema = z.object({
  attendanceId: z.string().min(1),
  breakfastEnabled: z.boolean(),
  lunchEnabled: z.boolean(),
  dinnerEnabled: z.boolean(),
  breakfastStatus: z.string().nullable().optional(),
  lunchStatus: z.string().nullable().optional(),
  dinnerStatus: z.string().nullable().optional(),
  stoolStatus: z.string().nullable().optional(),
  behaviors: z.array(z.string()).default([]),
  diaryNotes: z.string().max(2000).nullable().optional(),
  photoOfDayUrl: z
    .string()
    .max(4_500_000, "A foto excede o limite permitido.")
    .nullable()
    .optional(),
});

function sanitizeMealStatus(
  enabled: boolean,
  rawStatus: string | null | undefined
): string | null {
  if (!enabled || !rawStatus) return null;
  return VALID_MEAL_STATUS.has(rawStatus) ? rawStatus : null;
}

export async function saveDiaryEntryAction(
  payload: z.infer<typeof saveDiarySchema>
): Promise<DiaryActionResult> {
  const ctx = await requireScopedAuthContext();
  if (
    ctx.role === "TUTOR" ||
    !canAccessCareTabs(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)
  ) {
    return { ok: false, message: "Sem permissão para atualizar o diário." };
  }

  const parsed = saveDiarySchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados do diário inválidos.",
    };
  }

  const data = parsed.data;
  const existing = await prisma.attendance.findFirst({
    where: {
      id: data.attendanceId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      status: { in: ["PRESENT", "CHECKED_OUT"] },
    },
    select: {
      id: true,
      breakfastStatus: true,
      breakfastFilledAt: true,
      lunchStatus: true,
      lunchFilledAt: true,
      dinnerStatus: true,
      dinnerFilledAt: true,
    },
  });

  if (!existing) {
    return {
      ok: false,
      message: "Registro de presença não encontrado nesta filial.",
    };
  }

  const now = new Date();
  const breakfastStatus = sanitizeMealStatus(
    data.breakfastEnabled,
    data.breakfastStatus
  );
  const lunchStatus = sanitizeMealStatus(data.lunchEnabled, data.lunchStatus);
  const dinnerStatus = sanitizeMealStatus(data.dinnerEnabled, data.dinnerStatus);

  const stoolStatus =
    data.stoolStatus && VALID_STOOL_STATUS.has(data.stoolStatus)
      ? data.stoolStatus
      : null;
  const behaviors = data.behaviors.filter((b) => VALID_BEHAVIORS.has(b));
  const diaryNotes = data.diaryNotes?.trim() ? data.diaryNotes.trim() : null;

  const photoCheck = validateDataUrlUpload(data.photoOfDayUrl, {
    allowedMimes: ALLOWED_IMAGE_MIMES,
    maxBytes: MAX_UPLOAD_BYTES,
    allowHttps: true,
  });
  if (!photoCheck.ok) {
    return { ok: false, message: photoCheck.message };
  }
  const photoOfDayUrl = photoCheck.value;

  await prisma.attendance.update({
    where: { id: existing.id },
    data: {
      breakfastEnabled: data.breakfastEnabled,
      lunchEnabled: data.lunchEnabled,
      dinnerEnabled: data.dinnerEnabled,
      breakfastStatus,
      breakfastFilledAt: breakfastStatus ? now : null,
      lunchStatus,
      lunchFilledAt: lunchStatus ? now : null,
      dinnerStatus,
      dinnerFilledAt: dinnerStatus ? now : null,
      stoolStatus,
      behaviors,
      diaryNotes,
      photoOfDayUrl,
    },
  });

  revalidatePath("/dashboard/diario");
  revalidatePath("/dashboard/alimentacao");
  revalidatePath("/tutor");

  return { ok: true, message: "Diário atualizado com sucesso." };
}

const updateMealStatusSchema = z.object({
  attendanceId: z.string().min(1),
  meal: z.enum(["breakfast", "lunch", "dinner"]),
  status: z.enum(["COMEU_TUDO", "METADE", "RECUSOU"]),
});

export async function updateMealStatusAction(
  payload: z.infer<typeof updateMealStatusSchema>
): Promise<DiaryActionResult> {
  const ctx = await requireScopedAuthContext();
  if (
    ctx.role === "TUTOR" ||
    !canAccessCareTabs(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)
  ) {
    return { ok: false, message: "Sem permissão para registrar alimentação." };
  }

  const parsed = updateMealStatusSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, message: "Dados de alimentação inválidos." };
  }

  const { attendanceId, meal, status } = parsed.data;
  const attendance = await prisma.attendance.findFirst({
    where: {
      id: attendanceId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      status: { in: ["PRESENT", "CHECKED_OUT"] },
    },
    select: {
      id: true,
      breakfastEnabled: true,
      lunchEnabled: true,
      dinnerEnabled: true,
    },
  });

  if (!attendance) {
    return {
      ok: false,
      message: "Registro de presença não encontrado nesta filial.",
    };
  }

  const isEnabled =
    meal === "breakfast"
      ? attendance.breakfastEnabled
      : meal === "lunch"
        ? attendance.lunchEnabled
        : attendance.dinnerEnabled;

  if (!isEnabled) {
    return {
      ok: false,
      message: "Esta refeição não está habilitada para este cão hoje.",
    };
  }

  const now = new Date();
  const updateData: Record<string, unknown> = {};
  const mealKey: MealSlotKey = meal;
  if (mealKey === "breakfast") {
    updateData.breakfastStatus = status;
    updateData.breakfastFilledAt = now;
  } else if (mealKey === "lunch") {
    updateData.lunchStatus = status;
    updateData.lunchFilledAt = now;
  } else {
    updateData.dinnerStatus = status;
    updateData.dinnerFilledAt = now;
  }

  await prisma.attendance.update({
    where: { id: attendance.id },
    data: updateData,
  });

  revalidatePath("/dashboard/alimentacao");
  revalidatePath("/dashboard/diario");
  revalidatePath("/tutor");

  return { ok: true, message: "Refeição registrada." };
}

export async function administerMedicationDoseAction(
  doseLogId: string
): Promise<DiaryActionResult> {
  const ctx = await requireScopedAuthContext();
  if (
    ctx.role === "TUTOR" ||
    !canAccessCareTabs(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)
  ) {
    return { ok: false, message: "Sem permissão para registrar medicação." };
  }

  if (!doseLogId) {
    return { ok: false, message: "Dose inválida." };
  }

  const dose = await prisma.stayMedicationDoseLog.findFirst({
    where: {
      id: doseLogId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    include: {
      dog: { select: { name: true } },
      medicationItem: { select: { medicationName: true } },
    },
  });

  if (!dose) {
    return { ok: false, message: "Dose não encontrada nesta filial." };
  }

  if (dose.administeredAt) {
    return {
      ok: true,
      message: `Dose já registrada por ${dose.administeredByName || "Equipe"}.`,
    };
  }

  await prisma.stayMedicationDoseLog.update({
    where: { id: dose.id },
    data: {
      administeredAt: new Date(),
      administeredByName: ctx.name,
    },
  });

  revalidatePath("/dashboard/medicacao");
  revalidatePath("/dashboard/presenca");
  revalidatePath("/dashboard/checkout");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `${dose.medicationItem.medicationName} de ${dose.dog.name} marcado como aplicado por ${ctx.name}.`,
  };
}
