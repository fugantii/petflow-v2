import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const createInvoiceSchema = z.object({
  tenantId: z.string().min(1),
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/, "Mês inválido (YYYY-MM)."),
  description: z.string().trim().min(2).max(200),
  amount: z.coerce.number().positive("Informe um valor maior que zero."),
  dueDate: z.string().min(8),
  adminNote: z.string().trim().max(500).optional(),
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
  const parsed = createInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const tenant = await prisma.tenant.findUnique({
    where: { id: d.tenantId },
    select: { id: true, name: true },
  });
  if (!tenant) {
    return NextResponse.json(
      { error: "Creche não encontrada." },
      { status: 404 }
    );
  }

  const dueDateObj = new Date(`${d.dueDate.slice(0, 10)}T12:00:00-03:00`);
  if (Number.isNaN(dueDateObj.getTime())) {
    return NextResponse.json(
      { error: "Data de vencimento inválida." },
      { status: 400 }
    );
  }

  const invoice = await prisma.saasInvoice.create({
    data: {
      tenantId: d.tenantId,
      referenceMonth: d.referenceMonth,
      description: d.description,
      amount: d.amount,
      dueDate: dueDateObj,
      status: "PENDING",
      adminNote: d.adminNote?.trim() || null,
    },
  });

  return NextResponse.json({ invoice }, { status: 201 });
}
