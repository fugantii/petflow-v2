import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const billingSchema = z.object({
  isBillable: z.boolean(),
  planName: z.string().trim().min(2).max(100),
  monthlyFee: z.coerce.number().min(0),
  billingDueDay: z.coerce.number().int().min(1).max(28),
  billingStatus: z.enum(["TRIAL", "ACTIVE", "OVERDUE", "EXEMPT", "PAUSED"]),
  billingNotes: z.string().trim().max(500).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = billingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const tenant = await prisma.tenant.update({
    where: { id },
    data: {
      isBillable: d.isBillable,
      planName: d.planName,
      monthlyFee: d.isBillable ? d.monthlyFee : 0,
      billingDueDay: d.billingDueDay,
      billingStatus: d.isBillable ? d.billingStatus : "EXEMPT",
      billingNotes: d.billingNotes?.trim() || null,
    },
    select: {
      id: true,
      isBillable: true,
      planName: true,
      monthlyFee: true,
      billingDueDay: true,
      billingStatus: true,
      billingNotes: true,
    },
  });

  return NextResponse.json({ tenant });
}
