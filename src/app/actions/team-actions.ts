"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { deriveRoleFromJobRoles, isManagementRole } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export interface TeamActionResult {
  ok: boolean;
  message: string;
}

const VALID_JOB_ROLES = new Set(["ADMIN", "MANAGER", "VET", "MONITOR", "BATHER"]);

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
    .union([z.coerce.number().min(-90).max(90), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  longitude: z
    .union([z.coerce.number().min(-180).max(180), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  closingTime: z
    .string()
    .trim()
    .regex(timeRegex, "Horário de fechamento inválido (HH:MM)."),
  lateFeePerBlock: z.coerce
    .number()
    .min(0, "Taxa de atraso não pode ser negativa."),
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
});

export async function saveTeamMemberAction(
  payload: z.infer<typeof saveMemberSchema>
): Promise<TeamActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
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
    if (!data.password || data.password.length < 6) {
      return {
        ok: false,
        message: "A senha inicial deve ter pelo menos 6 caracteres.",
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

  if (data.password && data.password.length > 0 && data.password.length < 6) {
    return {
      ok: false,
      message: "A nova senha deve ter pelo menos 6 caracteres.",
    };
  }

  const nextPasswordHash =
    data.password && data.password.length >= 6
      ? await bcrypt.hash(data.password, 10)
      : undefined;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: existingUser.id },
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone || null,
        ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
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
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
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

  if (!data.id) {
    await prisma.branch.create({
      data: {
        tenantId,
        name: data.name,
        address: data.address || null,
        phone: data.phone || null,
        latitude: data.latitude ?? null,
        longitude: data.longitude ?? null,
        closingTime: data.closingTime,
        lateFeePerBlock: data.lateFeePerBlock,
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
      closingTime: data.closingTime,
      lateFeePerBlock: data.lateFeePerBlock,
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
  return { ok: true, message: "Parâmetros da filial atualizados com sucesso." };
}
