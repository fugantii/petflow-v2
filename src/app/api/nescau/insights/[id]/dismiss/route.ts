import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { canManageFinancialAndHR } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    if (!ctx.tenantId || !ctx.branchId) {
      return NextResponse.json(
        { error: "Unidade ativa não identificada." },
        { status: 400 }
      );
    }
    if (!canManageFinancialAndHR(ctx)) {
      return NextResponse.json(
        {
          error:
            "Apenas administradores e gerentes podem dispensar insights da nescAU.",
        },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const insight = await prisma.nescauInsight.findFirst({
      where: {
        id,
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
      },
      select: { id: true },
    });

    if (!insight) {
      return NextResponse.json(
        { error: "Insight não encontrado nesta filial." },
        { status: 404 }
      );
    }

    await prisma.nescauInsight.update({
      where: { id: insight.id },
      data: {
        status: "DISMISSED",
        actedByUserId: ctx.userId,
        actedAt: new Date(),
      },
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/inteligencia");

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    console.error("Erro ao dispensar insight da nescAU:", err);
    return NextResponse.json(
      { error: "Erro interno ao dispensar insight." },
      { status: 500 }
    );
  }
}
