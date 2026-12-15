"use server";

import { revalidatePath } from "next/cache";
import { ContractType } from "@prisma/client";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { buildContractHtmlAndTitle } from "@/lib/contract-template";
import {
  sendAdaptationApprovedEmail,
  sendPendingContractEmail,
} from "@/lib/mailer";
import {
  calculateTutorMonthlyFee,
  extractBranchPricing,
  formatCurrencyBRL,
} from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export interface ContractActionResult {
  ok: boolean;
  message: string;
  contractId?: string;
  tutorId?: string;
  tutorName?: string;
  dogName?: string;
}

export async function approveAdaptationAction(
  attendanceId: string
): Promise<ContractActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para aprovar adaptações." };
  }

  const attendance = await prisma.attendance.findFirst({
    where: {
      id: attendanceId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      modality: "ADAPTATION",
    },
    include: {
      dog: {
        include: {
          tutorLinks: {
            include: {
              tutor: {
                select: { id: true, name: true, email: true },
              },
            },
            orderBy: [{ isPrimary: "desc" }],
          },
        },
      },
    },
  });

  if (!attendance) {
    return { ok: false, message: "Registro de adaptação não encontrado." };
  }

  if (!attendance.adaptationReport?.trim()) {
    return {
      ok: false,
      message: "Esta adaptação ainda não possui relatório comportamental preenchido.",
    };
  }

  if (attendance.adaptationApprovedAt) {
    return {
      ok: false,
      message: "Esta adaptação já foi aprovada anteriormente.",
    };
  }

  await prisma.attendance.update({
    where: { id: attendance.id },
    data: {
      adaptationApprovedAt: new Date(),
    },
  });

  const primaryTutor = attendance.dog.tutorLinks[0]?.tutor ?? null;
  let mailNotice = "";
  if (primaryTutor?.email) {
    const mailRes = await sendAdaptationApprovedEmail({
      to: primaryTutor.email,
      recipientName: primaryTutor.name,
      tenantName: ctx.tenant.name,
      dogName: attendance.dog.name,
      tenantSlug: ctx.tenant.slug,
    });
    if (mailRes.sent) {
      mailNotice = " E-mail enviado ao tutor.";
    }
  }

  revalidatePath("/dashboard/contratos");
  revalidatePath("/dashboard");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `Adaptação de ${attendance.dog.name} aprovada e liberada no Portal do Tutor!${mailNotice}`,
    tutorId: primaryTutor?.id,
    tutorName: primaryTutor?.name,
    dogName: attendance.dog.name,
  };
}

const generateContractSchema = z.object({
  tutorId: z.string().min(1, "Selecione um tutor."),
  type: z.nativeEnum(ContractType).default("INITIAL"),
  notes: z.string().trim().max(1500).optional(),
});

export async function generateContractAction(
  payload: z.input<typeof generateContractSchema>
): Promise<ContractActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para gerar contratos." };
  }

  const parsed = generateContractSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const { tutorId, type, notes } = parsed.data;
  const { tenantId, branchId } = ctx;

  const [branch, tutor] = await Promise.all([
    prisma.branch.findFirst({
      where: { id: branchId, tenantId },
    }),
    prisma.tutor.findFirst({
      where: {
        id: tutorId,
        tenantId,
      },
      include: {
        dogLinks: {
          where: {
            dog: {
              tenantId,
              branchId,
              isActive: true,
            },
          },
          include: {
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
    }),
  ]);

  if (!branch) {
    return { ok: false, message: "Filial ativa não encontrada." };
  }

  if (!tutor) {
    return { ok: false, message: "Tutor não encontrado nesta creche." };
  }

  const activeDogs = tutor.dogLinks.map((l) => l.dog);
  if (activeDogs.length === 0) {
    return {
      ok: false,
      message: `${tutor.name} não possui cães ativos vinculados nesta filial.`,
    };
  }

  const pricing = extractBranchPricing(branch);
  const feeCalculation = calculateTutorMonthlyFee({
    dogs: activeDogs,
    pricing,
    exemptFromServiceFees: tutor.exemptFromServiceFees,
  });

  const { title, contentHtml } = buildContractHtmlAndTitle({
    type,
    tenantName: ctx.tenant.name,
    branchName: branch.name,
    branchAddress: branch.address,
    branchPhone: branch.phone,
    tutorName: tutor.name,
    tutorEmail: tutor.email,
    tutorPhone: tutor.phone,
    tutorCpf: tutor.cpf,
    tutorAddress: tutor.address,
    pricing,
    feeCalculation,
    notes,
  });

  const created = await prisma.contract.create({
    data: {
      tenantId,
      branchId,
      tutorId: tutor.id,
      type,
      title,
      contentHtml,
      monthlyAmount: feeCalculation.totalAmount,
      status: "PENDING_SIGNATURE",
    },
  });

  const monthlyAmountLabel = tutor.exemptFromServiceFees
    ? "R$ 0,00 — Benefício Sócio/Equipe"
    : formatCurrencyBRL(feeCalculation.totalAmount);

  let mailNotice = "";
  if (tutor.email) {
    const mailRes = await sendPendingContractEmail({
      to: tutor.email,
      recipientName: tutor.name,
      tenantName: ctx.tenant.name,
      tenantSlug: ctx.tenant.slug,
      contractTitle: title,
      isAddendum: type === "ADDENDUM",
      monthlyAmountLabel,
    });
    if (mailRes.sent) {
      mailNotice = " E-mail de notificação enviado ao tutor.";
    }
  }

  revalidatePath("/dashboard/contratos");
  revalidatePath("/dashboard/caes");
  revalidatePath("/dashboard");
  revalidatePath("/tutor");

  return {
    ok: true,
    contractId: created.id,
    tutorId: tutor.id,
    tutorName: tutor.name,
    message: `${type === "ADDENDUM" ? "Aditivo contratual" : "Contrato inicial"} gerado para ${tutor.name}!${mailNotice}`,
  };
}

export async function cancelContractAction(
  contractId: string
): Promise<ContractActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para cancelar contratos." };
  }

  const updated = await prisma.contract.updateMany({
    where: {
      id: contractId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      status: "PENDING_SIGNATURE",
    },
    data: {
      status: "CANCELED",
    },
  });

  if (updated.count === 0) {
    return {
      ok: false,
      message: "Contrato pendente não encontrado nesta filial.",
    };
  }

  revalidatePath("/dashboard/contratos");
  revalidatePath("/dashboard");
  revalidatePath("/tutor");

  return { ok: true, message: "Contrato cancelado com sucesso." };
}
