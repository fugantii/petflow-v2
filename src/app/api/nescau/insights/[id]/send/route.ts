import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { canManageFinancialAndHR } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const sendSchema = z.object({
  mode: z.enum(["portal", "mark_sent"]).optional(),
  customMessage: z.string().trim().max(2000).optional(),
});

export async function POST(
  request: Request,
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
            "Apenas administradores e gerentes podem agir sobre os insights da nescAU.",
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
      select: {
        id: true,
        tutorId: true,
        suggestedMessage: true,
        status: true,
      },
    });

    if (!insight) {
      return NextResponse.json(
        { error: "Insight não encontrado nesta filial." },
        { status: 404 }
      );
    }

    let bodyRaw: unknown = {};
    try {
      bodyRaw = await request.json();
    } catch {
      bodyRaw = {};
    }

    const parsed = sendSchema.safeParse(bodyRaw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos para envio." },
        { status: 400 }
      );
    }

    const mode = parsed.data.mode ?? (insight.tutorId ? "portal" : "mark_sent");
    const customMessage = parsed.data.customMessage?.trim();
    const now = new Date();

    if (mode === "portal") {
      if (!insight.tutorId) {
        return NextResponse.json(
          { error: "Este alerta não possui tutor vinculado." },
          { status: 400 }
        );
      }

      const content = customMessage || insight.suggestedMessage?.trim();
      if (!content) {
        return NextResponse.json(
          { error: "Não há mensagem sugerida para enviar." },
          { status: 400 }
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.message.create({
          data: {
            tenantId: ctx.tenantId!,
            branchId: ctx.branchId!,
            channel: "TUTOR_DIRECT",
            tutorId: insight.tutorId,
            senderUserId: ctx.userId,
            senderName: ctx.name,
            content,
            readByStaffAt: now,
            readByTutorAt: null,
          },
        });

        await tx.nescauInsight.update({
          where: { id: insight.id },
          data: {
            suggestedMessage: content,
            status: "SENT",
            actedByUserId: ctx.userId,
            actedAt: now,
          },
        });
      });
    } else {
      await prisma.nescauInsight.update({
        where: { id: insight.id },
        data: {
          ...(customMessage ? { suggestedMessage: customMessage } : {}),
          status: "SENT",
          actedByUserId: ctx.userId,
          actedAt: now,
        },
      });
    }

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/inteligencia");
    revalidatePath("/dashboard/mensagens");
    revalidatePath("/tutor");

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    console.error("Erro ao enviar insight da nescAU:", err);
    return NextResponse.json(
      { error: "Erro interno ao enviar insight." },
      { status: 500 }
    );
  }
}
