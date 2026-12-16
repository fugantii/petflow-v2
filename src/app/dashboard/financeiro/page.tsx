import { redirect } from "next/navigation";
import {
  FinanceClient,
  type FinanceExpenseItem,
  type FinanceLedgerItem,
  type FinancePayrollOutflowItem,
  type FinanceTutorOption,
} from "@/components/finance/finance-client";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { resolveLedgerItemsBreakdown } from "@/lib/finance-breakdown";
import { canManageFinancialAndHR } from "@/lib/permissions";
import {
  extractBranchPricing,
  getSaoPauloCurrentMonthString,
} from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function getMonthDateBoundsSP(referenceMonth: string) {
  const [yStr, mStr] = referenceMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: new Date(`${referenceMonth}-01T00:00:00.000-03:00`),
    end: new Date(
      `${referenceMonth}-${String(lastDay).padStart(2, "0")}T23:59:59.999-03:00`
    ),
  };
}

export default async function FinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const ctx = await requireScopedAuthContext();

  if (!canManageFinancialAndHR(ctx)) {
    redirect("/dashboard");
  }

  const sp = await searchParams;
  const referenceMonth =
    sp.month && /^\d{4}-\d{2}$/.test(sp.month)
      ? sp.month
      : getSaoPauloCurrentMonthString();

  const { start, end } = getMonthDateBoundsSP(referenceMonth);

  const [rawBranch, rawLedgers, rawExpenses, rawPayrolls, rawTutors] =
    await Promise.all([
      prisma.branch.findFirst({
        where: { id: ctx.branchId, tenantId: ctx.tenantId },
      }),
      prisma.ledgerEntry.findMany({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          referenceMonth,
        },
        select: {
          id: true,
          tutorId: true,
          dogId: true,
          category: true,
          description: true,
          amount: true,
          referenceMonth: true,
          status: true,
          paidAt: true,
          createdAt: true,
          itemsBreakdown: true,
          paymentProofStatus: true,
          paymentProofUploadedAt: true,
          tutor: {
            select: {
              name: true,
              exemptFromServiceFees: true,
              dogLinks: {
                where: {
                  dog: {
                    tenantId: ctx.tenantId,
                    branchId: ctx.branchId,
                    isActive: true,
                  },
                },
                select: {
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
          },
          dog: { select: { name: true } },
        },
        orderBy: [{ createdAt: "desc" }],
      }),
    prisma.expenseEntry.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        expenseDate: { gte: start, lte: end },
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.staffPayrollRecord.findMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        referenceMonth,
        status: "PAID",
      },
      include: {
        user: { select: { name: true } },
      },
      orderBy: [{ paidAt: "desc" }],
    }),
    prisma.tutor.findMany({
      where: {
        tenantId: ctx.tenantId,
        OR: [
          { branchId: ctx.branchId },
          {
            dogLinks: {
              some: { dog: { branchId: ctx.branchId, isActive: true } },
            },
          },
        ],
      },
      orderBy: { name: "asc" },
      include: {
        dogLinks: {
          where: {
            dog: { tenantId: ctx.tenantId, branchId: ctx.branchId, isActive: true },
          },
          include: {
            dog: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  const branchPricing = rawBranch ? extractBranchPricing(rawBranch) : null;

  const ledgerEntries: FinanceLedgerItem[] = rawLedgers.map((l) => {
    const amount = Number(l.amount);
    return {
      id: l.id,
      tutorId: l.tutorId,
      tutorName: l.tutor.name,
      dogId: l.dogId,
      dogName: l.dog?.name ?? null,
      category: l.category,
      description: l.description,
      amount,
      referenceMonth: l.referenceMonth,
      status: l.status,
      paidAt: l.paidAt ? l.paidAt.toISOString() : null,
      createdAt: l.createdAt.toISOString(),
      itemsBreakdown: resolveLedgerItemsBreakdown({
        rawItemsBreakdown: l.itemsBreakdown,
        category: l.category,
        description: l.description,
        amount,
        dogName: l.dog?.name ?? null,
        tutorDogs: l.tutor.dogLinks.map((dl) => dl.dog),
        branchPricing,
        exemptFromServiceFees: l.tutor.exemptFromServiceFees,
      }),
      hasPaymentProof:
        Boolean(l.paymentProofUploadedAt) &&
        (l.paymentProofStatus ?? "NONE") !== "NONE",
      paymentProofStatus: l.paymentProofStatus ?? "NONE",
      paymentProofUploadedAt: l.paymentProofUploadedAt
        ? l.paymentProofUploadedAt.toISOString()
        : null,
    };
  });

  const expenses: FinanceExpenseItem[] = rawExpenses.map((e) => ({
    id: e.id,
    description: e.description,
    category: e.category,
    supplierName: e.supplierName,
    amount: Number(e.amount),
    expenseDate: e.expenseDate.toISOString(),
    dueDate: e.dueDate ? e.dueDate.toISOString() : null,
    paymentMethod: e.paymentMethod,
    status: e.status,
    receiptUrl: e.receiptUrl,
    notes: e.notes,
  }));

  const paidPayrolls: FinancePayrollOutflowItem[] = rawPayrolls.map((p) => ({
    id: p.id,
    userName: p.user.name,
    netAmount: Number(p.netAmount),
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
    pixKey: p.pixKey,
  }));

  const tutorOptions: FinanceTutorOption[] = rawTutors.map((t) => ({
    id: t.id,
    name: t.name,
    exemptFromServiceFees: t.exemptFromServiceFees,
    dogs: t.dogLinks.map((l) => l.dog),
  }));

  return (
    <FinanceClient
      tenantName={ctx.tenant.name}
      tenantLogoUrl={ctx.tenant.logoUrl}
      branchName={ctx.activeBranch.name}
      referenceMonth={referenceMonth}
      ledgerEntries={ledgerEntries}
      expenses={expenses}
      paidPayrolls={paidPayrolls}
      tutorOptions={tutorOptions}
    />
  );
}
