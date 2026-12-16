"use server";

import { revalidatePath } from "next/cache";
import {
  ExpenseStatus,
  LedgerCategory,
  LedgerStatus,
  Prisma,
} from "@prisma/client";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { computeMonthlyBillingPreview } from "@/lib/monthly-billing";
import { canManageFinancialAndHR } from "@/lib/permissions";
import { roundCurrency } from "@/lib/pricing";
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
  referenceMonth: string,
  selectedTutorIds?: string[]
): Promise<FinanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageFinancialAndHR(ctx)) {
    return { ok: false, message: "Sem permissão para gerar mensalidades." };
  }

  if (!monthRegex.test(referenceMonth)) {
    return { ok: false, message: "Competência inválida (use AAAA-MM)." };
  }

  const { tenantId, branchId } = ctx;
  const preview = await computeMonthlyBillingPreview({
    tenantId,
    branchId,
    referenceMonth,
  });

  if ("error" in preview) {
    return { ok: false, message: preview.error };
  }

  const selectedSet =
    Array.isArray(selectedTutorIds) ? new Set(selectedTutorIds) : null;

  if (selectedSet && selectedSet.size === 0) {
    return {
      ok: false,
      message: "Selecione pelo menos um tutor para gerar as cobranças.",
    };
  }

  const targets = selectedSet
    ? preview.eligibleTutors.filter((t) => selectedSet.has(t.tutorId))
    : preview.eligibleTutors;

  const skippedExisting = preview.alreadyGeneratedTutors.length;
  let exemptCount = 0;

  const toCreate: Prisma.LedgerEntryCreateManyInput[] = targets.map((t) => {
    if (t.exemptFromServiceFees) exemptCount += 1;
    return {
      tenantId,
      branchId,
      tutorId: t.tutorId,
      category: "MONTHLY" as LedgerCategory,
      description: t.description,
      amount: t.totalAmount,
      referenceMonth,
      status: (t.exemptFromServiceFees ? "EXEMPT" : "OPEN") as LedgerStatus,
      itemsBreakdown: t.itemsBreakdown as unknown as Prisma.InputJsonValue,
    };
  });

  if (toCreate.length > 0) {
    await prisma.ledgerEntry.createMany({ data: toCreate });
  }

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
  revalidatePath("/tutor");

  const createdCount = toCreate.length;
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
  if (!canManageFinancialAndHR(ctx)) {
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
  if (!canManageFinancialAndHR(ctx)) {
    return { ok: false, message: "Sem permissão para atualizar lançamentos." };
  }

  const existing = await prisma.ledgerEntry.findFirst({
    where: {
      id: entryId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    select: { id: true, paymentProofStatus: true },
  });

  if (!existing) {
    return { ok: false, message: "Lançamento não encontrado nesta filial." };
  }

  await prisma.ledgerEntry.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      paidAt: nextStatus === "PAID" ? new Date() : null,
      ...(nextStatus === "PAID" &&
      existing.paymentProofStatus &&
      existing.paymentProofStatus !== "NONE"
        ? { paymentProofStatus: "APPROVED" }
        : {}),
    },
  });

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/dashboard");
  revalidatePath("/tutor");

  return {
    ok: true,
    message:
      nextStatus === "PAID"
        ? "Pagamento confirmado, baixado no financeiro e lançado no Livro-Caixa!"
        : "Lançamento dispensado / isentado.",
  };
}

export async function rejectLedgerProofAction(
  entryId: string
): Promise<FinanceActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageFinancialAndHR(ctx)) {
    return { ok: false, message: "Sem permissão para recusar comprovante." };
  }

  const updated = await prisma.ledgerEntry.updateMany({
    where: {
      id: entryId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    data: {
      paymentProofStatus: "REJECTED",
    },
  });

  if (updated.count === 0) {
    return { ok: false, message: "Lançamento não encontrado nesta filial." };
  }

  revalidatePath("/dashboard/financeiro");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: "Comprovante recusado. O tutor já pode enviar um novo arquivo.",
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
  if (!canManageFinancialAndHR(ctx)) {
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
  if (!canManageFinancialAndHR(ctx)) {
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
