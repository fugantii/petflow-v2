"use server";

import { revalidatePath } from "next/cache";
import { PayrollStatus } from "@prisma/client";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import { roundCurrency } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_UPLOAD_MIMES,
  MAX_UPLOAD_BYTES,
  validateDataUrlUpload,
} from "@/lib/upload-security";

export interface PayrollActionResult {
  ok: boolean;
  message: string;
}

const savePayrollSchema = z.object({
  id: z.string().optional(),
  userId: z.string().min(1, "Selecione o colaborador."),
  referenceMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Competência inválida (AAAA-MM)."),
  baseSalary: z.coerce.number().min(0, "Salário base inválido."),
  bonus: z.coerce.number().min(0, "Bônus inválido.").default(0),
  deductions: z.coerce.number().min(0, "Descontos inválidos.").default(0),
  pixKey: z.string().trim().max(200).optional(),
  status: z.nativeEnum(PayrollStatus).default("PENDING"),
  receiptUrl: z.string().trim().optional(),
});

export async function saveStaffPayrollAction(
  payload: z.input<typeof savePayrollSchema>
): Promise<PayrollActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return {
      ok: false,
      message: "Sem permissão para gerenciar folha de pagamento.",
    };
  }

  const parsed = savePayrollSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  const receiptCheck = validateDataUrlUpload(data.receiptUrl, {
    allowedMimes: ALLOWED_UPLOAD_MIMES,
    maxBytes: MAX_UPLOAD_BYTES,
    allowHttps: true,
  });
  if (!receiptCheck.ok) {
    return { ok: false, message: receiptCheck.message };
  }

  const targetUser = await prisma.user.findFirst({
    where: {
      id: data.userId,
      tenantId: ctx.tenantId,
      role: { notIn: ["SUPER_ADMIN", "TUTOR"] },
    },
    select: { id: true, name: true },
  });

  if (!targetUser) {
    return { ok: false, message: "Colaborador não encontrado nesta creche." };
  }

  const baseSalary = roundCurrency(data.baseSalary);
  const bonus = roundCurrency(data.bonus);
  const deductions = roundCurrency(data.deductions);
  const netAmount = roundCurrency(Math.max(0, baseSalary + bonus - deductions));

  const existing = data.id
    ? await prisma.staffPayrollRecord.findFirst({
        where: {
          id: data.id,
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
        },
      })
    : await prisma.staffPayrollRecord.findFirst({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          userId: targetUser.id,
          referenceMonth: data.referenceMonth,
        },
      });

  if (existing) {
    await prisma.staffPayrollRecord.update({
      where: { id: existing.id },
      data: {
        baseSalary,
        bonus,
        deductions,
        netAmount,
        pixKey: data.pixKey || null,
        status: data.status,
        paidAt:
          data.status === "PAID" ? existing.paidAt ?? new Date() : null,
        receiptUrl: receiptCheck.value,
      },
    });
  } else {
    await prisma.staffPayrollRecord.create({
      data: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        userId: targetUser.id,
        referenceMonth: data.referenceMonth,
        baseSalary,
        bonus,
        deductions,
        netAmount,
        pixKey: data.pixKey || null,
        status: data.status,
        paidAt: data.status === "PAID" ? new Date() : null,
        receiptUrl: receiptCheck.value,
      },
    });
  }

  revalidatePath("/dashboard/rh");
  revalidatePath("/dashboard/holerites");
  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message: `Folha de ${targetUser.name} (${data.referenceMonth}) salva com sucesso!`,
  };
}

export async function markPayrollPaidAction(
  payrollId: string
): Promise<PayrollActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para confirmar pagamentos." };
  }

  const existing = await prisma.staffPayrollRecord.findFirst({
    where: {
      id: payrollId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    include: {
      user: { select: { name: true } },
    },
  });

  if (!existing) {
    return { ok: false, message: "Holerite não encontrado nesta filial." };
  }

  await prisma.staffPayrollRecord.update({
    where: { id: existing.id },
    data: {
      status: "PAID",
      paidAt: new Date(),
    },
  });

  revalidatePath("/dashboard/rh");
  revalidatePath("/dashboard/holerites");
  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message: `Pagamento de ${existing.user.name} confirmado e refletido no Livro-Caixa!`,
  };
}
