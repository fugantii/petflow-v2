import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { formatDateBR } from "@/lib/date";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const rejectSchema = z.object({
  adminNote: z
    .string()
    .trim()
    .min(3, "Informe o motivo da recusa (mínimo 3 caracteres).")
    .max(500),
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

    if (!ctx.tenantId || !ctx.branchId || !canManageOperationsAdmin(ctx)) {
      return NextResponse.json(
        { error: "Sem permissão para recusar solicitações de reposição." },
        { status: 403 }
      );
    }

    const json = await request.json().catch(() => null);
    const parsed = rejectSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Informe o motivo da recusa." },
        { status: 400 }
      );
    }

    const { id } = await context.params;
    const { adminNote } = parsed.data;
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.replacementRequest.findFirst({
        where: {
          id,
          tenantId: ctx.tenantId!,
          branchId: ctx.branchId!,
          status: "PENDING",
        },
        include: {
          dog: { select: { name: true } },
          credit: { select: { id: true, expiresAt: true } },
        },
      });

      if (!reqRow) {
        return { error: "Solicitação pendente não encontrada.", status: 404 as const };
      }

      await tx.replacementRequest.update({
        where: { id: reqRow.id },
        data: {
          status: "REJECTED",
          adminNote,
          reviewedByUserId: ctx.userId,
          reviewedAt: now,
        },
      });

      const creditStillValid = reqRow.credit.expiresAt >= now;
      await tx.replacementCredit.update({
        where: { id: reqRow.creditId },
        data: {
          status: creditStillValid ? "AVAILABLE" : "EXPIRED",
        },
      });

      await tx.message.create({
        data: {
          tenantId: ctx.tenantId!,
          branchId: ctx.branchId!,
          channel: "TUTOR_DIRECT",
          tutorId: reqRow.tutorId,
          senderUserId: ctx.userId,
          senderName: ctx.name,
          content: `Sua solicitação de reposição para ${reqRow.dog.name} em ${formatDateBR(reqRow.requestedDate)} foi recusada. Motivo: ${adminNote}.${creditStillValid ? " Seu crédito foi liberado para escolher outra data no mesmo mês." : ""}`,
          readByStaffAt: now,
          readByTutorAt: null,
        },
      });

      return {
        ok: true as const,
        dogName: reqRow.dog.name,
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    revalidatePath("/dashboard/pedidos");
    revalidatePath("/dashboard/presenca");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/mensagens");
    revalidatePath("/tutor");

    return NextResponse.json({
      ok: true,
      message: `Solicitação de reposição de ${result.dogName} recusada e crédito devolvido ao tutor.`,
    });
  } catch (err) {
    console.error("Erro ao recusar reposição:", err);
    return NextResponse.json(
      { error: "Erro interno ao recusar solicitação de reposição." },
      { status: 500 }
    );
  }
}
