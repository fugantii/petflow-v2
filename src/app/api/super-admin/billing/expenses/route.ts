import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const expenseSchema = z.object({
  category: z.enum(["INFRA", "DOMAIN", "MARKETING", "TAXES", "TOOLS", "OTHER"]),
  description: z.string().trim().min(2).max(200),
  amount: z.coerce.number().positive("Informe um valor maior que zero."),
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/),
  expenseDate: z.string().min(8),
  status: z.enum(["PENDING", "PAID"]).default("PAID"),
});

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
  const month = searchParams.get("month");

  const expenses = await prisma.saasExpense.findMany({
    where: month && /^\d{4}-\d{2}$/.test(month) ? { referenceMonth: month } : undefined,
    orderBy: { expenseDate: "desc" },
  });

  return NextResponse.json({ expenses });
}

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
  const parsed = expenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const dateObj = new Date(`${d.expenseDate.slice(0, 10)}T12:00:00-03:00`);
  if (Number.isNaN(dateObj.getTime())) {
    return NextResponse.json({ error: "Data inválida." }, { status: 400 });
  }

  const expense = await prisma.saasExpense.create({
    data: {
      category: d.category,
      description: d.description,
      amount: d.amount,
      referenceMonth: d.referenceMonth,
      expenseDate: dateObj,
      status: d.status,
    },
  });

  return NextResponse.json({ expense }, { status: 201 });
}
