"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { UserRole } from "@prisma/client";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { encryptCpf, hashCpf } from "@/lib/cpf-crypto";
import { isValidCpf, maskCpfLgpd, normalizeCpf } from "@/lib/cpf-format";
import { generateStrongTempPassword } from "@/lib/password-generator";
import { validateStrongPassword } from "@/lib/password-policy";
import {
  CADASTRAL_FORBIDDEN_MESSAGE,
  canManageCadastral,
} from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export interface TutorActionResult {
  ok: boolean;
  message: string;
}

const saveTutorSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Informe o nome do tutor."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  phone: z.string().trim().min(6, "Informe o telefone do tutor."),
  cpf: z.string().trim().optional(),
  address: z.string().trim().optional(),
  authorizedPickups: z.string().trim().optional(),
  exemptFromServiceFees: z.boolean().default(false),
  initialPassword: z.string().optional(),
});

const addCoTutorSchema = z.object({
  tutorId: z.string().min(1),
  name: z.string().trim().min(2, "Informe o nome do co-tutor."),
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  phone: z.string().trim().min(6, "Informe o telefone do co-tutor."),
  relationship: z.string().trim().min(2, "Informe o parentesco / vínculo."),
  password: z
    .string()
    .min(8, "A senha do co-tutor deve ter pelo menos 8 caracteres."),
  cpf: z.string().trim().optional(),
  cpfConsentAccepted: z.boolean().optional(),
});

export async function saveTutorAction(
  payload: z.infer<typeof saveTutorSchema>
): Promise<TutorActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageCadastral(ctx)) {
    return { ok: false, message: CADASTRAL_FORBIDDEN_MESSAGE };
  }

  const parsed = saveTutorSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  const { tenantId, branchId } = ctx;

  if (!data.id) {
    const existingTutor = await prisma.tutor.findFirst({
      where: {
        tenantId,
        branchId,
        email: { equals: data.email, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (existingTutor) {
      return {
        ok: false,
        message: "Já existe um tutor cadastrado com este e-mail nesta filial.",
      };
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true, tenantId: true },
    });

    if (existingUser && existingUser.tenantId !== tenantId) {
      return {
        ok: false,
        message: "Este e-mail pertence a uma conta de outra creche.",
      };
    }

    let userId: string | null = existingUser?.id ?? null;

    if (!userId) {
      const customPwd = data.initialPassword?.trim() ?? "";
      if (customPwd.length > 0) {
        const pwdCheck = validateStrongPassword(customPwd, {
          email: data.email,
          name: data.name,
        });
        if (!pwdCheck.valid) {
          return {
            ok: false,
            message:
              pwdCheck.errors[0] ??
              "A senha inicial não atende à política de senha forte.",
          };
        }
      }
      const pwd = customPwd.length > 0 ? customPwd : generateStrongTempPassword();
      const passwordHash = await bcrypt.hash(pwd, 10);

      const newUser = await prisma.user.create({
        data: {
          tenantId,
          name: data.name,
          email: data.email,
          phone: data.phone,
          passwordHash,
          passwordChangedAt: new Date(),
          mustChangePassword: customPwd.length === 0,
          role: UserRole.TUTOR,
          jobRoles: [],
          allowedBranchIds: [branchId],
          exemptFromServiceFees: data.exemptFromServiceFees,
          isActive: true,
        },
        select: { id: true },
      });
      userId = newUser.id;
    }

    await prisma.tutor.create({
      data: {
        tenantId,
        branchId,
        userId,
        name: data.name,
        email: data.email,
        phone: data.phone,
        cpf: data.cpf || null,
        address: data.address || null,
        authorizedPickups: data.authorizedPickups || null,
        exemptFromServiceFees: data.exemptFromServiceFees,
      },
    });

    revalidatePath("/dashboard/tutores");
    revalidatePath("/dashboard/caes");
    revalidatePath("/dashboard");
    return { ok: true, message: "Tutor cadastrado com sucesso." };
  }

  const tutor = await prisma.tutor.findFirst({
    where: {
      id: data.id,
      tenantId,
      branchId,
    },
    select: { id: true, userId: true },
  });

  if (!tutor) {
    return { ok: false, message: "Tutor não encontrado nesta filial." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.tutor.update({
      where: { id: tutor.id },
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        cpf: data.cpf || null,
        address: data.address || null,
        authorizedPickups: data.authorizedPickups || null,
        exemptFromServiceFees: data.exemptFromServiceFees,
      },
    });

    if (tutor.userId) {
      await tx.user.update({
        where: { id: tutor.userId },
        data: {
          exemptFromServiceFees: data.exemptFromServiceFees,
        },
      });
    }
  });

  revalidatePath("/dashboard/tutores");
  revalidatePath("/dashboard/caes");
  revalidatePath("/dashboard/equipe");
  return { ok: true, message: "Tutor atualizado com sucesso." };
}

export async function addCoTutorAction(
  payload: z.infer<typeof addCoTutorSchema>
): Promise<TutorActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageCadastral(ctx)) {
    return { ok: false, message: CADASTRAL_FORBIDDEN_MESSAGE };
  }

  const parsed = addCoTutorSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  const { tenantId, branchId } = ctx;

  const tutor = await prisma.tutor.findFirst({
    where: {
      id: data.tutorId,
      tenantId,
      branchId,
    },
    select: { id: true },
  });

  if (!tutor) {
    return { ok: false, message: "Tutor principal não encontrado nesta filial." };
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true, tenantId: true, coTutorProfile: { select: { id: true } } },
  });

  if (existingUser && existingUser.tenantId !== tenantId) {
    return {
      ok: false,
      message: "Este e-mail já está em uso em outra creche.",
    };
  }

  if (existingUser?.coTutorProfile) {
    return {
      ok: false,
      message: "Este e-mail já está vinculado a outro co-tutor.",
    };
  }

  const cpfDigits = normalizeCpf(data.cpf);
  let cpfEncryptedValue: string | null = null;
  let cpfHashValue: string | null = null;
  let cpfMaskedValue: string | null = null;
  let cpfConsentAtValue: Date | null = null;
  let cpfPurposeValue: string | null = null;

  if (cpfDigits.length > 0) {
    if (!isValidCpf(cpfDigits)) {
      return {
        ok: false,
        message: "CPF inválido. Verifique os 11 dígitos informados.",
      };
    }
    if (!data.cpfConsentAccepted) {
      return {
        ok: false,
        message:
          "Confirme o consentimento LGPD para armazenar o CPF do co-tutor.",
      };
    }

    cpfHashValue = hashCpf(cpfDigits, tenantId);
    const dupCpf = await prisma.coTutor.findFirst({
      where: { tenantId, cpfHash: cpfHashValue },
      select: { id: true },
    });
    if (dupCpf) {
      return {
        ok: false,
        message: "Já existe um co-tutor cadastrado com este CPF nesta creche.",
      };
    }

    cpfEncryptedValue = encryptCpf(cpfDigits);
    cpfMaskedValue = maskCpfLgpd(cpfDigits);
    cpfConsentAtValue = new Date();
    cpfPurposeValue = "IDENTIFICACAO_RETIRADA_AUTORIZADA";
  }

  const pwdCheck = validateStrongPassword(data.password, {
    email: data.email,
    name: data.name,
  });
  if (!pwdCheck.valid) {
    return {
      ok: false,
      message:
        pwdCheck.errors[0] ??
        "A senha do co-tutor não atende à política de senha forte.",
    };
  }

  const passwordHash = await bcrypt.hash(data.password, 10);

  await prisma.$transaction(async (tx) => {
    let coTutorUserId = existingUser?.id;

    if (!coTutorUserId) {
      const createdUser = await tx.user.create({
        data: {
          tenantId,
          name: data.name,
          email: data.email,
          phone: data.phone,
          passwordHash,
          passwordChangedAt: new Date(),
          role: UserRole.TUTOR,
          jobRoles: [],
          allowedBranchIds: [branchId],
          isActive: true,
        },
        select: { id: true },
      });
      coTutorUserId = createdUser.id;
    }

    await tx.coTutor.create({
      data: {
        tenantId,
        tutorId: tutor.id,
        userId: coTutorUserId,
        name: data.name,
        email: data.email,
        phone: data.phone,
        relationship: data.relationship,
        cpfEncrypted: cpfEncryptedValue,
        cpfHash: cpfHashValue,
        cpfMasked: cpfMaskedValue,
        cpfConsentAt: cpfConsentAtValue,
        cpfPurpose: cpfPurposeValue,
      },
    });
  });

  revalidatePath("/dashboard/tutores");
  return {
    ok: true,
    message: "Co-tutor cadastrado com acesso individual próprio.",
  };
}

export async function removeCoTutorAction(
  coTutorId: string
): Promise<TutorActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageCadastral(ctx)) {
    return { ok: false, message: CADASTRAL_FORBIDDEN_MESSAGE };
  }

  const existing = await prisma.coTutor.findFirst({
    where: {
      id: coTutorId,
      tenantId: ctx.tenantId,
      tutor: { branchId: ctx.branchId },
    },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, message: "Co-tutor não encontrado nesta filial." };
  }

  await prisma.$transaction([
    prisma.coTutor.update({
      where: { id: existing.id },
      data: {
        cpfEncrypted: null,
        cpfHash: null,
        cpfMasked: null,
      },
    }),
    prisma.coTutor.delete({
      where: { id: existing.id },
    }),
  ]);

  revalidatePath("/dashboard/tutores");
  return { ok: true, message: "Co-tutor removido." };
}
