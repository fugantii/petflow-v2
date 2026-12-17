import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { generatePixBrCode, normalizePixKey } from "@/lib/pix";
import { getSaoPauloCurrentMonthString } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (!ctx.isSuperAdmin && ctx.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month");
  const month =
    monthParam && /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam
      : getSaoPauloCurrentMonthString();

  const [settings, tenants, rawInvoices, expenses] = await Promise.all([
    prisma.platformBillingSettings.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        companyName: "PetFlow",
        pixCity: "SAO PAULO",
        defaultDueDay: 10,
      },
    }),
    prisma.tenant.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        isBillable: true,
        planName: true,
        monthlyFee: true,
        billingDueDay: true,
        billingStatus: true,
        billingNotes: true,
        nescauEnabledForTutors: true,
        nescauEnabledForStaff: true,
        nescauPausedForTutorsByTenant: true,
        nescauBasicFaqEnabled: true,
        nescauOperationsEnabled: true,
        nescauFinancialEnabled: true,
        nescauProactiveEnabled: true,
        nescauMarketRadarEnabled: true,
      },
    }),
    prisma.saasInvoice.findMany({
      where: { referenceMonth: month },
      orderBy: [{ status: "asc" }, { dueDate: "asc" }],
      select: {
        id: true,
        tenantId: true,
        referenceMonth: true,
        description: true,
        amount: true,
        dueDate: true,
        status: true,
        paidAt: true,
        paymentMethod: true,
        paymentProofUploadedAt: true,
        paymentProofStatus: true,
        adminNote: true,
        createdAt: true,
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            isBillable: true,
          },
        },
      },
    }),
    prisma.saasExpense.findMany({
      where: { referenceMonth: month },
      orderBy: { expenseDate: "desc" },
    }),
  ]);

  const normalizedPixKey = settings.pixKey
    ? normalizePixKey(settings.pixKey, settings.pixKeyType)
    : "";

  const invoices = rawInvoices.map((inv) => {
    const pixCode =
      normalizedPixKey && inv.amount > 0 && inv.status !== "CANCELLED"
        ? generatePixBrCode({
            pixKey: normalizedPixKey,
            merchantName: settings.pixRecipientName || settings.companyName,
            merchantCity: settings.pixCity || "SAO PAULO",
            amount: inv.amount,
            txid: `PFSAAS${inv.id.slice(-16)}`,
          })
        : null;

    return {
      id: inv.id,
      tenantId: inv.tenantId,
      tenantName: inv.tenant.name,
      tenantSlug: inv.tenant.slug,
      referenceMonth: inv.referenceMonth,
      description: inv.description,
      amount: inv.amount,
      dueDate: inv.dueDate.toISOString(),
      status: inv.status,
      paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
      paymentMethod: inv.paymentMethod,
      hasPaymentProof:
        Boolean(inv.paymentProofUploadedAt) ||
        inv.paymentProofStatus !== "NONE",
      paymentProofUploadedAt: inv.paymentProofUploadedAt
        ? inv.paymentProofUploadedAt.toISOString()
        : null,
      paymentProofStatus: inv.paymentProofStatus,
      adminNote: inv.adminNote,
      createdAt: inv.createdAt.toISOString(),
      pixCode,
    };
  });

  const mrrAtivo = tenants
    .filter((t) => t.isActive && t.isBillable && t.billingStatus !== "PAUSED")
    .reduce((acc, t) => acc + (t.monthlyFee || 0), 0);

  const recebidoMes = invoices
    .filter((i) => i.status === "PAID")
    .reduce((acc, i) => acc + i.amount, 0);

  const emAbertoMes = invoices
    .filter((i) => i.status === "PENDING" || i.status === "OVERDUE")
    .reduce((acc, i) => acc + i.amount, 0);

  const pendingProofsCount = invoices.filter(
    (i) => i.paymentProofStatus === "PENDING_REVIEW"
  ).length;

  const despesasMes = expenses
    .filter((e) => e.status === "PAID")
    .reduce((acc, e) => acc + e.amount, 0);

  const resultadoLiquido = recebidoMes - despesasMes;

  return NextResponse.json({
    month,
    kpis: {
      mrrAtivo,
      recebidoMes,
      emAbertoMes,
      pendingProofsCount,
      despesasMes,
      resultadoLiquido,
    },
    settings,
    tenants,
    invoices,
    expenses: expenses.map((e) => ({
      ...e,
      expenseDate: e.expenseDate.toISOString(),
      createdAt: e.createdAt.toISOString(),
    })),
  });
}
