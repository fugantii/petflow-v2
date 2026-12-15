"use server";

import { revalidatePath } from "next/cache";
import { ExpenseStatus, LedgerCategory, LedgerStatus } from "@prisma/client";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { isManagementRole } from "@/lib/constants";
import {
  calculateTutorMonthlyFee,
  extractBranchPricing,
  roundCurrency,
} from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_UPLOAD_MIMES,
  MAX_UPLOAD_BYTES,
  validateDataUrlUpload,
} from "@/lib/upload-security";

export interface FinanceActionResult {
  ok: boolean;
  message: string;
}

const monthRegex = /^\d{4}-\d{2}$/;

export async function generateMonthlyLedgersAction(
  referenceMonth: string
): Promise<FinanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para gerar mensalidades." };
  }

  if (!monthRegex.test(referenceMonth)) {
    return { ok: false, message: "Competência inválida (use AAAA-MM)." };
  }

  const { tenantId, branchId } = ctx;

  const [branch, tutors, existingMonthEntries] = await Promise.all([
    prisma.branch.findFirst({
      where: { id: branchId, tenantId },
    }),
    prisma.tutor.findMany({
      where: {
        tenantId,
        OR: [
          { branchId },
          {
            dogLinks: {
              some: {
                dog: { branchId, isActive: true },
              },
            },
          },
        ],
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
        contracts: {
          where: {
            tenantId,
            branchId,
            status: "SIGNED",
          },
          select: { id: true },
          take: 1,
        },
      },
    }),
    prisma.ledgerEntry.findMany({
      where: {
        tenantId,
        branchId,
        referenceMonth,
        category: "MONTHLY",
      },
      select: { tutorId: true },
    }),
  ]);

  if (!branch) {
    return { ok: false, message: "Filial ativa não encontrada." };
  }

  const existingTutorIds = new Set(existingMonthEntries.map((e) => e.tutorId));
  const pricing = extractBranchPricing(branch);

  let createdCount = 0;
  let skippedExisting = 0;
  let exemptCount = 0;

  const toCreate: {
    tenantId: string;
    branchId: string;
    tutorId: string;
    category: LedgerCategory;
    description: string;
    amount: number;
    referenceMonth: string;
    status: LedgerStatus;
  }[] = [];

  for (const tutor of tutors) {
    const activeDogs = tutor.dogLinks.map((l) => l.dog);
    const hasFixedWeekdays = activeDogs.some((d) => d.fixedWeekdays.length > 0);
    const hasSignedContract = tutor.contracts.length > 0;

    if (!hasFixedWeekdays && !hasSignedContract) {
      continue;
    }

    if (existingTutorIds.has(tutor.id)) {
      skippedExisting += 1;
      continue;
    }

    const calc = calculateTutorMonthlyFee({
      dogs: activeDogs,
      pricing,
      exemptFromServiceFees: tutor.exemptFromServiceFees,
    });

    if (!tutor.exemptFromServiceFees && calc.totalAmount <= 0) {
      continue;
    }

    const dogNames = activeDogs.map((d) => d.name).join(", ");
    const description = tutor.exemptFromServiceFees
      ? `Mensalidade ${referenceMonth} (${dogNames || "Benefício Sócio/Equipe"}) — Isento`
      : `Mensalidade Creche ${referenceMonth} (${dogNames || tutor.name})`;

    toCreate.push({
      tenantId,
      branchId,
      tutorId: tutor.id,
      category: "MONTHLY",
      description,
      amount: tutor.exemptFromServiceFees ? 0 : calc.totalAmount,
      referenceMonth,
      status: tutor.exemptFromServiceFees ? "EXEMPT" : "OPEN",
    });

    createdCount += 1;
    if (tutor.exemptFromServiceFees) exemptCount += 1;
  }

  if (toCreate.length > 0) {
    await prisma.ledgerEntry.createMany({ data: toCreate });
  }

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
  revalidatePath("/tutor");

  if (createdCount === 0) {
    return {
      ok: true,
      message:
        skippedExisting > 0
          ? `Todas as mensalidades elegíveis de ${referenceMonth} já haviam sido geradas (${skippedExisting} tutor(es)).`
          : `Nenhum tutor elegível com dias fixos ou contrato assinado encontrado para gerar mensalidades em ${referenceMonth}.`,
    };
  }

  return {
    ok: true,
    message: `${createdCount} mensalidade(s) gerada(s) para ${referenceMonth}${exemptCount > 0 ? ` (${exemptCount} isenta(s) Sócio/Equipe)` : ""}${skippedExisting > 0 ? ` • ${skippedExisting} já existente(s) ignorada(s)` : ""}.`,
  };
}

const createManualLedgerSchema = z.object({
  tutorId: z.string().min(1, "Selecione um tutor."),
  dogId: z.string().optional().nullable(),
  category: z.nativeEnum(LedgerCategory),
  description: z.string().trim().min(2, "Informe a descrição."),
  amount: z.coerce.number().min(0.01, "Informe um valor maior que zero."),
  referenceMonth: z.string().regex(monthRegex, "Mês inválido (AAAA-MM)."),
  markAsPaid: z.boolean().default(false),
});

export async function createManualLedgerAction(
  payload: z.input<typeof createManualLedgerSchema>
): Promise<FinanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para criar lançamentos." };
  }

  const parsed = createManualLedgerSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  const tutor = await prisma.tutor.findFirst({
    where: { id: data.tutorId, tenantId: ctx.tenantId },
    select: { id: true, exemptFromServiceFees: true },
  });

  if (!tutor) {
    return { ok: false, message: "Tutor não encontrado nesta creche." };
  }

  if (data.dogId) {
    const dog = await prisma.dog.findFirst({
      where: {
        id: data.dogId,
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
      },
      select: { id: true },
    });
    if (!dog) {
      return { ok: false, message: "Cão não encontrado nesta filial." };
    }
  }

  const rawAmount = roundCurrency(Math.abs(data.amount));
  const finalAmount = data.category === "DISCOUNT" ? -rawAmount : rawAmount;

  await prisma.ledgerEntry.create({
    data: {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      tutorId: tutor.id,
      dogId: data.dogId || null,
      category: data.category,
      description: data.description,
      amount: finalAmount,
      referenceMonth: data.referenceMonth,
      status: data.markAsPaid ? "PAID" : "OPEN",
      paidAt: data.markAsPaid ? new Date() : null,
    },
  });

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
  revalidatePath("/tutor");

  return { ok: true, message: "Lançamento financeiro registrado com sucesso." };
}

export async function updateLedgerStatusAction(
  entryId: string,
  nextStatus: "PAID" | "WAIVED"
): Promise<FinanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para atualizar lançamentos." };
  }

  const existing = await prisma.ledgerEntry.findFirst({
    where: {
      id: entryId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, message: "Lançamento não encontrado nesta filial." };
  }

  await prisma.ledgerEntry.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      paidAt: nextStatus === "PAID" ? new Date() : null,
    },
  });

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
  revalidatePath("/tutor");

  return {
    ok: true,
    message:
      nextStatus === "PAID"
        ? "Pagamento confirmado e baixado no financeiro!"
        : "Lançamento dispensado / isentado.",
  };
}

const saveExpenseSchema = z.object({
  id: z.string().optional(),
  description: z.string().trim().min(2, "Informe a descrição da despesa."),
  category: z.string().trim().min(2, "Informe a categoria."),
  supplierName: z.string().trim().optional(),
  amount: z.coerce.number().min(0.01, "Valor deve ser maior que zero."),
  expenseDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data da despesa inválida."),
  dueDate: z.string().optional(),
  paymentMethod: z.string().trim().min(2, "Informe a forma de pagamento."),
  status: z.nativeEnum(ExpenseStatus).default("PAID"),
  receiptUrl: z.string().trim().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function saveExpenseAction(
  payload: z.input<typeof saveExpenseSchema>
): Promise<FinanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para gerenciar despesas." };
  }

  const parsed = saveExpenseSchema.safeParse(payload);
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

  const expenseDate = new Date(`${data.expenseDate}T12:00:00-03:00`);
  const dueDate =
    data.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate)
      ? new Date(`${data.dueDate}T12:00:00-03:00`)
      : null;

  if (!data.id) {
    await prisma.expenseEntry.create({
      data: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        description: data.description,
        category: data.category,
        supplierName: data.supplierName || null,
        amount: roundCurrency(data.amount),
        expenseDate,
        dueDate,
        paymentMethod: data.paymentMethod,
        status: data.status,
        receiptUrl: receiptCheck.value,
        notes: data.notes || null,
        createdByUserId: ctx.userId,
      },
    });

    revalidatePath("/dashboard/financeiro");
    revalidatePath("/dashboard");
    return { ok: true, message: "Despesa registrada com sucesso." };
  }

  const existing = await prisma.expenseEntry.findFirst({
    where: {
      id: data.id,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    select: { id: true },
  });

  if (!existing) {
    return { ok: false, message: "Despesa não encontrada nesta filial." };
  }

  await prisma.expenseEntry.update({
    where: { id: existing.id },
    data: {
      description: data.description,
      category: data.category,
      supplierName: data.supplierName || null,
      amount: roundCurrency(data.amount),
      expenseDate,
      dueDate,
      paymentMethod: data.paymentMethod,
      status: data.status,
      receiptUrl: receiptCheck.value,
      notes: data.notes || null,
    },
  });

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
  return { ok: true, message: "Despesa atualizada com sucesso." };
}

export async function markExpensePaidAction(
  expenseId: string
): Promise<FinanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!isManagementRole(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)) {
    return { ok: false, message: "Sem permissão para atualizar despesas." };
  }

  const updated = await prisma.expenseEntry.updateMany({
    where: {
      id: expenseId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    data: {
      status: "PAID",
    },
  });

  if (updated.count === 0) {
    return { ok: false, message: "Despesa não encontrada nesta filial." };
  }

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
  return { ok: true, message: "Despesa marcada como paga." };
}
