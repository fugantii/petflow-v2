"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { deriveRoleFromJobRoles } from "@/lib/constants";
import { canManageFinancialAndHR } from "@/lib/permissions";
import { validateStrongPassword } from "@/lib/password-policy";
import { prisma } from "@/lib/prisma";

export interface TeamActionResult {
  ok: boolean;
  message: string;
}

const VALID_JOB_ROLES = new Set([
  "ADMIN",
  "MANAGER",
  "ADMINISTRATIVE",
  "VET",
  "MONITOR",
  "BATHER",
]);

const saveMemberSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Informe o nome do membro."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  phone: z.string().trim().optional(),
  password: z.string().optional(),
  jobRoles: z
    .array(z.string())
    .min(1, "Selecione pelo menos uma função na creche.")
    .refine(
      (roles) => roles.every((r) => VALID_JOB_ROLES.has(r)),
      "Função inválida selecionada."
    ),
  allBranches: z.boolean(),
  allowedBranchIds: z.array(z.string()).default([]),
  isAlsoTutor: z.boolean().default(false),
  exemptFromServiceFees: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

const timeRegex = /^\d{2}:\d{2}$/;

const saveBranchSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Informe o nome da filial."),
  address: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  latitude: z
    .union([
      z.coerce
        .number()
        .min(-90, "Latitude deve estar entre -90 e 90.")
        .max(90, "Latitude deve estar entre -90 e 90."),
      z.literal(""),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  longitude: z
    .union([
      z.coerce
        .number()
        .min(-180, "Longitude deve estar entre -180 e 180.")
        .max(180, "Longitude deve estar entre -180 e 180."),
      z.literal(""),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  geofenceRadiusMeters: z.coerce
    .number()
    .int()
    .min(50, "Raio da portaria deve ser de no mínimo 50 metros.")
    .max(2000, "Raio da portaria deve ser de no máximo 2000 metros.")
    .optional(),
  closingTime: z
    .string()
    .trim()
    .regex(timeRegex, "Horário de fechamento inválido (HH:MM)."),
  lateFeeToleranceMinutes: z.coerce
    .number()
    .int()
    .min(0, "Tolerância de atraso não pode ser negativa.")
    .max(120, "Tolerância máxima é de 120 minutos.")
    .optional(),
  lateFeePerBlock: z.coerce
    .number()
    .min(0, "Taxa de atraso não pode ser negativa."),
  lateFeeBlockMinutes: z.coerce
    .number()
    .int()
    .min(1, "Bloco de atraso deve ser de pelo menos 1 minuto.")
    .optional(),
  price1xWeek: z.coerce.number().min(0, "Valor inválido.").optional(),
  price2xWeek: z.coerce.number().min(0, "Valor inválido.").optional(),
  price3xWeek: z.coerce.number().min(0, "Valor inválido.").optional(),
  price4xWeek: z.coerce.number().min(0, "Valor inválido.").optional(),
  price5xWeek: z.coerce.number().min(0, "Valor inválido.").optional(),
  extraDayPrice: z.coerce.number().min(0, "Valor inválido.").optional(),
  defaultHotelDailyRate: z.coerce.number().min(0, "Valor inválido.").optional(),
  hotelExtraHourRate: z.coerce
    .number()
    .min(0, "Valor da hora adicional de hotel não pode ser negativo.")
    .optional(),
  hotelExtraHourToleranceMinutes: z.coerce
    .number()
    .int()
    .min(0, "Tolerância de hora adicional não pode ser negativa.")
    .max(60, "Tolerância máxima é de 60 minutos.")
    .optional(),
  siblingDiscountPercent: z.coerce
    .number()
    .min(0, "Desconto mínimo é 0%.")
    .max(100, "Desconto máximo é 100%.")
    .optional(),
  maxDaycareCapacity: z.coerce
    .number()
    .int()
    .min(1, "Capacidade de creche deve ser pelo menos 1."),
  maxHotelCapacity: z.coerce
    .number()
    .int()
    .min(0, "Capacidade de hotel não pode ser negativa."),
  breakfastTime: z
    .string()
    .trim()
    .regex(timeRegex, "Horário de café inválido (HH:MM)."),
  lunchTime: z
    .string()
    .trim()
    .regex(timeRegex, "Horário de almoço inválido (HH:MM)."),
  dinnerTime: z
    .string()
    .trim()
    .regex(timeRegex, "Horário de jantar inválido (HH:MM)."),
  medicationAdminAlertMinutes: z.coerce
    .number()
    .int()
    .min(5, "Alerta de medicação deve ser de no mínimo 5 minutos."),
  mealAdminAlertMinutes: z.coerce
    .number()
    .int()
    .min(5, "Alerta de refeição deve ser de no mínimo 5 minutos."),
  pixKey: z.string().trim().max(120).optional().nullable(),
  pixKeyType: z
    .enum(["CNPJ", "CPF", "EMAIL", "PHONE", "RANDOM", ""])
    .optional()
    .nullable(),
  pixRecipientName: z.string().trim().max(25).optional().nullable(),
  pixCity: z.string().trim().max(15).optional().nullable(),
});

export async function saveTeamMemberAction(
  payload: z.infer<typeof saveMemberSchema>
): Promise<TeamActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageFinancialAndHR(ctx)) {
    return { ok: false, message: "Sem permissão para gerenciar a equipe." };
  }

  const parsed = saveMemberSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  const tenantId = ctx.tenantId;

  // Valida filiais pertencentes ao tenant
  const tenantBranches = await prisma.branch.findMany({
    where: { tenantId },
    select: { id: true },
  });
  const validBranchIdSet = new Set(tenantBranches.map((b) => b.id));
  const filteredBranchIds = data.allBranches
    ? []
    : data.allowedBranchIds.filter((id) => validBranchIdSet.has(id));

  if (!data.allBranches && filteredBranchIds.length === 0) {
    return {
      ok: false,
      message: "Selecione pelo menos uma filial ou marque 'Todas as filiais'.",
    };
  }

  const derivedRole = deriveRoleFromJobRoles(data.jobRoles);
  const effectiveExempt = data.isAlsoTutor ? data.exemptFromServiceFees : false;
  const defaultTutorBranchId = filteredBranchIds[0] ?? ctx.branchId;

  if (!data.id) {
    const pwdCheck = validateStrongPassword(data.password ?? "", {
      email: data.email,
      name: data.name,
    });
    if (!data.password || !pwdCheck.valid) {
      return {
        ok: false,
        message:
          pwdCheck.errors[0] ??
          "A senha inicial não atende à política de senha forte.",
      };
    }

    const emailInUse = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });
    if (emailInUse) {
      return { ok: false, message: "Este e-mail já está em uso." };
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          tenantId,
          name: data.name,
          email: data.email,
          phone: data.phone || null,
          passwordHash,
          passwordChangedAt: new Date(),
          role: derivedRole,
          jobRoles: data.jobRoles,
          allowedBranchIds: filteredBranchIds,
          isAlsoTutor: data.isAlsoTutor,
          exemptFromServiceFees: effectiveExempt,
          isActive: data.isActive,
        },
      });

      if (data.isAlsoTutor) {
        const existingTutor = await tx.tutor.findFirst({
          where: {
            tenantId,
            OR: [
              { userId: createdUser.id },
              { email: { equals: data.email, mode: "insensitive" } },
            ],
          },
        });

        if (existingTutor) {
          await tx.tutor.update({
            where: { id: existingTutor.id },
            data: {
              userId: createdUser.id,
              name: data.name,
              phone: data.phone || existingTutor.phone,
              isStaffOrPartnerBenefit: true,
              exemptFromServiceFees: effectiveExempt,
            },
          });
        } else {
          await tx.tutor.create({
            data: {
              tenantId,
              branchId: defaultTutorBranchId,
              userId: createdUser.id,
              name: data.name,
              email: data.email,
              phone: data.phone || "Não informado",
              isStaffOrPartnerBenefit: true,
              exemptFromServiceFees: effectiveExempt,
            },
          });
        }
      }
    });

    revalidatePath("/dashboard/equipe");
    revalidatePath("/dashboard/tutores");
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Membro da equipe cadastrado com sucesso." };
  }

  // Edição
  const existingUser = await prisma.user.findFirst({
    where: {
      id: data.id,
      tenantId,
      role: { notIn: ["SUPER_ADMIN", "TUTOR"] },
    },
    select: { id: true },
  });

  if (!existingUser) {
    return { ok: false, message: "Membro não encontrado nesta creche." };
  }

  const emailConflict = await prisma.user.findFirst({
    where: {
      email: data.email,
      id: { not: existingUser.id },
    },
    select: { id: true },
  });
  if (emailConflict) {
    return { ok: false, message: "Já existe outro usuário com este e-mail." };
  }

  if (data.password && data.password.length > 0) {
    const pwdCheck = validateStrongPassword(data.password, {
      email: data.email,
      name: data.name,
    });
    if (!pwdCheck.valid) {
      return {
        ok: false,
        message:
          pwdCheck.errors[0] ??
          "A nova senha não atende à política de senha forte.",
      };
    }
  }

  const nextPasswordHash =
    data.password && data.password.length > 0
      ? await bcrypt.hash(data.password, 10)
      : undefined;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: existingUser.id },
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone || null,
        ...(nextPasswordHash
          ? {
              passwordHash: nextPasswordHash,
              passwordChangedAt: new Date(),
              mustChangePassword: false,
            }
          : {}),
        role: derivedRole,
        jobRoles: data.jobRoles,
        allowedBranchIds: filteredBranchIds,
        isAlsoTutor: data.isAlsoTutor,
        exemptFromServiceFees: effectiveExempt,
        isActive: data.isActive,
      },
    });

    const existingTutor = await tx.tutor.findFirst({
      where: {
        tenantId,
        OR: [
          { userId: existingUser.id },
          { email: { equals: data.email, mode: "insensitive" } },
        ],
      },
    });

    if (data.isAlsoTutor) {
      if (existingTutor) {
        await tx.tutor.update({
          where: { id: existingTutor.id },
          data: {
            userId: existingUser.id,
            name: data.name,
            email: data.email,
            phone: data.phone || existingTutor.phone,
            isStaffOrPartnerBenefit: true,
            exemptFromServiceFees: effectiveExempt,
          },
        });
      } else {
        await tx.tutor.create({
          data: {
            tenantId,
            branchId: defaultTutorBranchId,
            userId: existingUser.id,
            name: data.name,
            email: data.email,
            phone: data.phone || "Não informado",
            isStaffOrPartnerBenefit: true,
            exemptFromServiceFees: effectiveExempt,
          },
        });
      }
    } else if (existingTutor) {
      await tx.tutor.update({
        where: { id: existingTutor.id },
        data: {
          exemptFromServiceFees: false,
        },
      });
    }
  });

  revalidatePath("/dashboard/equipe");
  revalidatePath("/dashboard/tutores");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Membro da equipe atualizado com sucesso." };
}

export async function saveBranchAction(
  payload: z.input<typeof saveBranchSchema>
): Promise<TeamActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageFinancialAndHR(ctx)) {
    return { ok: false, message: "Sem permissão para gerenciar filiais." };
  }

  const parsed = saveBranchSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  const tenantId = ctx.tenantId;

  const hasLat = data.latitude !== undefined && data.latitude !== null;
  const hasLng = data.longitude !== undefined && data.longitude !== null;
  if (hasLat !== hasLng) {
    return {
      ok: false,
      message: "Informe tanto a Latitude quanto a Longitude (ou deixe ambos vazios).",
    };
  }

  if (!data.id) {
    await prisma.branch.create({
      data: {
        tenantId,
        name: data.name,
        address: data.address || null,
        phone: data.phone || null,
        latitude: data.latitude ?? null,
        longitude: data.longitude ?? null,
        ...(data.geofenceRadiusMeters !== undefined
          ? { geofenceRadiusMeters: data.geofenceRadiusMeters }
          : {}),
        closingTime: data.closingTime,
        ...(data.lateFeeToleranceMinutes !== undefined
          ? { lateFeeToleranceMinutes: data.lateFeeToleranceMinutes }
          : {}),
        lateFeePerBlock: data.lateFeePerBlock,
        ...(data.hotelExtraHourRate !== undefined
          ? { hotelExtraHourRate: data.hotelExtraHourRate }
          : {}),
        ...(data.hotelExtraHourToleranceMinutes !== undefined
          ? { hotelExtraHourToleranceMinutes: data.hotelExtraHourToleranceMinutes }
          : {}),
        maxDaycareCapacity: data.maxDaycareCapacity,
        maxHotelCapacity: data.maxHotelCapacity,
        breakfastTime: data.breakfastTime,
        lunchTime: data.lunchTime,
        dinnerTime: data.dinnerTime,
        medicationAdminAlertMinutes: data.medicationAdminAlertMinutes,
        mealAdminAlertMinutes: data.mealAdminAlertMinutes,
      },
    });

    revalidatePath("/dashboard/equipe");
    revalidatePath("/dashboard/configuracoes");
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Filial cadastrada com sucesso." };
  }

  const existingBranch = await prisma.branch.findFirst({
    where: { id: data.id, tenantId },
    select: { id: true },
  });

  if (!existingBranch) {
    return { ok: false, message: "Filial não encontrada nesta creche." };
  }

  await prisma.branch.update({
    where: { id: existingBranch.id },
    data: {
      name: data.name,
      address: data.address || null,
      phone: data.phone || null,
      ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
      ...(data.longitude !== undefined ? { longitude: data.longitude } : {}),
      ...(data.geofenceRadiusMeters !== undefined
        ? { geofenceRadiusMeters: data.geofenceRadiusMeters }
        : {}),
      closingTime: data.closingTime,
      ...(data.lateFeeToleranceMinutes !== undefined
        ? { lateFeeToleranceMinutes: data.lateFeeToleranceMinutes }
        : {}),
      lateFeePerBlock: data.lateFeePerBlock,
      ...(data.lateFeeBlockMinutes !== undefined
        ? { lateFeeBlockMinutes: data.lateFeeBlockMinutes }
        : {}),
      ...(data.price1xWeek !== undefined
        ? { price1xWeek: data.price1xWeek }
        : {}),
      ...(data.price2xWeek !== undefined
        ? { price2xWeek: data.price2xWeek }
        : {}),
      ...(data.price3xWeek !== undefined
        ? { price3xWeek: data.price3xWeek }
        : {}),
      ...(data.price4xWeek !== undefined
        ? { price4xWeek: data.price4xWeek }
        : {}),
      ...(data.price5xWeek !== undefined
        ? { price5xWeek: data.price5xWeek }
        : {}),
      ...(data.extraDayPrice !== undefined
        ? { extraDayPrice: data.extraDayPrice }
        : {}),
      ...(data.defaultHotelDailyRate !== undefined
        ? { defaultHotelDailyRate: data.defaultHotelDailyRate }
        : {}),
      ...(data.hotelExtraHourRate !== undefined
        ? { hotelExtraHourRate: data.hotelExtraHourRate }
        : {}),
      ...(data.hotelExtraHourToleranceMinutes !== undefined
        ? { hotelExtraHourToleranceMinutes: data.hotelExtraHourToleranceMinutes }
        : {}),
      ...(data.siblingDiscountPercent !== undefined
        ? { siblingDiscountPercent: data.siblingDiscountPercent }
        : {}),
      maxDaycareCapacity: data.maxDaycareCapacity,
      maxHotelCapacity: data.maxHotelCapacity,
      breakfastTime: data.breakfastTime,
      lunchTime: data.lunchTime,
      dinnerTime: data.dinnerTime,
      medicationAdminAlertMinutes: data.medicationAdminAlertMinutes,
      mealAdminAlertMinutes: data.mealAdminAlertMinutes,
      ...(data.pixKey !== undefined
        ? { pixKey: data.pixKey?.trim() || null }
        : {}),
      ...(data.pixKeyType !== undefined
        ? { pixKeyType: data.pixKeyType || null }
        : {}),
      ...(data.pixRecipientName !== undefined
        ? {
            pixRecipientName:
              data.pixRecipientName
                ?.normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .trim()
                .slice(0, 25) || null,
          }
        : {}),
      ...(data.pixCity !== undefined
        ? {
            pixCity:
              data.pixCity
                ?.normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .trim()
                .slice(0, 15) || "SAO PAULO",
          }
        : {}),
    },
  });

  revalidatePath("/dashboard/equipe");
  revalidatePath("/dashboard/configuracoes");
  revalidatePath("/dashboard/contratos");
  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard/tv");
  revalidatePath("/tutor");
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Parâmetros da filial atualizados com sucesso." };
}

const saveBranchPricingSchema = z.object({
  price1xWeek: z.coerce.number().min(0, "Valor 1x/semana inválido."),
  price2xWeek: z.coerce.number().min(0, "Valor 2x/semana inválido."),
  price3xWeek: z.coerce.number().min(0, "Valor 3x/semana inválido."),
  price4xWeek: z.coerce.number().min(0, "Valor 4x/semana inválido."),
  price5xWeek: z.coerce.number().min(0, "Valor 5x/semana inválido."),
  extraDayPrice: z.coerce.number().min(0, "Valor de dia extra inválido."),
  defaultHotelDailyRate: z.coerce.number().min(0, "Diária de hotel inválida."),
  hotelExtraHourRate: z.coerce
    .number()
    .min(0, "Valor da hora adicional de hotel inválido.")
    .optional(),
  hotelExtraHourToleranceMinutes: z.coerce
    .number()
    .int()
    .min(0, "Tolerância não pode ser negativa.")
    .max(60, "Tolerância máxima é 60 minutos.")
    .optional(),
  siblingDiscountPercent: z.coerce
    .number()
    .min(0, "Desconto mínimo é 0%.")
    .max(100, "Desconto máximo é 100%."),
  lateFeePerBlock: z.coerce.number().min(0, "Taxa de atraso inválida."),
  lateFeeBlockMinutes: z.coerce
    .number()
    .int()
    .min(1, "Bloco de atraso deve ser de pelo menos 1 minuto."),
});

export async function saveBranchPricingAction(
  payload: z.input<typeof saveBranchPricingSchema>
): Promise<TeamActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageFinancialAndHR(ctx)) {
    return {
      ok: false,
      message: "Sem permissão para atualizar a tabela de preços.",
    };
  }

  const parsed = saveBranchPricingSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const existing = await prisma.branch.findFirst({
    where: { id: ctx.branchId, tenantId: ctx.tenantId },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, message: "Filial ativa não encontrada." };
  }

  await prisma.branch.update({
    where: { id: existing.id },
    data: parsed.data,
  });

  revalidatePath("/dashboard/configuracoes");
  revalidatePath("/dashboard/contratos");
  revalidatePath("/dashboard/financeiro");
  return {
    ok: true,
    message: "Tabela de preços da unidade atualizada com sucesso.",
  };
}
