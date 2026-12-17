import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const generateSchema = z.object({
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/, "Mês inválido (YYYY-MM)."),
  previewOnly: z.boolean().default(false),
});

export async function POST(request: Request) {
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

  const body = await request.json().catch(() => null);
  const parsed = generateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const { referenceMonth, previewOnly } = parsed.data;

  const [tenants, existingInvoices] = await Promise.all([
    prisma.tenant.findMany({
      where: {
        isActive: true,
        isBillable: true,
        monthlyFee: { gt: 0 },
        billingStatus: { notIn: ["EXEMPT", "PAUSED"] },
      },
      select: {
        id: true,
        name: true,
        planName: true,
        monthlyFee: true,
        billingDueDay: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.saasInvoice.findMany({
      where: {
        referenceMonth,
        status: { not: "CANCELLED" },
      },
      select: { tenantId: true },
    }),
  ]);

  const existingTenantIds = new Set(existingInvoices.map((i) => i.tenantId));

  const candidates = tenants
    .filter((t) => !existingTenantIds.has(t.id))
    .map((t) => {
      const day = String(Math.min(28, Math.max(1, t.billingDueDay || 10))).padStart(2, "0");
      const dueDateStr = `${referenceMonth}-${day}`;
      return {
        tenantId: t.id,
        tenantName: t.name,
        planName: t.planName,
        amount: t.monthlyFee,
        dueDate: new Date(`${dueDateStr}T12:00:00-03:00`),
        dueDateStr,
        description: `Assinatura ${t.planName} — ${referenceMonth}`,
      };
    });

  if (previewOnly) {
    return NextResponse.json({
      referenceMonth,
      candidates: candidates.map((c) => ({
        tenantId: c.tenantId,
        tenantName: c.tenantName,
        planName: c.planName,
        amount: c.amount,
        dueDateStr: c.dueDateStr,
        description: c.description,
      })),
    });
  }

  if (candidates.length === 0) {
    return NextResponse.json({
      createdCount: 0,
      message: "Todas as creches faturáveis já possuem cobrança neste mês.",
    });
  }

  const created = await prisma.saasInvoice.createMany({
    data: candidates.map((c) => ({
      tenantId: c.tenantId,
      referenceMonth,
      description: c.description,
      amount: c.amount,
      dueDate: c.dueDate,
      status: "PENDING",
    })),
  });

  return NextResponse.json({
    createdCount: created.count,
    message: `${created.count} cobrança(s) gerada(s) para ${referenceMonth}.`,
  });
}
