import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const rejectSchema = z.object({
  adminNote: z
    .string()
    .trim()
    .min(3, "Informe o motivo da recusa para o tutor.")
    .max(500),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.tenantId || !ctx.branchId) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (!canManageOperationsAdmin(ctx)) {
    return NextResponse.json(
      { error: "Sem permissão para recusar solicitações de co-tutor." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = rejectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Motivo obrigatório." },
      { status: 400 }
    );
  }

  const reqRow = await prisma.coTutorRequest.findFirst({
    where: {
      id,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    select: {
      id: true,
      status: true,
      fullName: true,
      requestedByTutorId: true,
    },
  });

  if (!reqRow) {
    return NextResponse.json(
      { error: "Solicitação não encontrada." },
      { status: 404 }
    );
  }

  if (reqRow.status !== "PENDING") {
    return NextResponse.json(
      { error: "Esta solicitação já foi processada." },
      { status: 409 }
    );
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.coTutorRequest.update({
      where: { id: reqRow.id },
      data: {
        status: "REJECTED",
        adminNote: parsed.data.adminNote,
        reviewedByUserId: ctx.userId,
        reviewedAt: now,
        // Minimização LGPD imediata na recusa:
        cpfEncrypted: null,
        cpfHash: null,
      },
    }),
    prisma.message.create({
      data: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        channel: "TUTOR_DIRECT",
        tutorId: reqRow.requestedByTutorId,
        senderUserId: ctx.userId,
        senderName: ctx.name,
        content: `A solicitação de cadastro de co-tutor para ${reqRow.fullName} não foi aprovada. Motivo: ${parsed.data.adminNote}`,
        readByStaffAt: now,
        readByTutorAt: null,
      },
    }),
  ]);

  revalidatePath("/dashboard/pedidos");
  revalidatePath("/tutor");

  return NextResponse.json({
    ok: true,
    message: "Solicitação recusada e dados sensíveis descartados conforme LGPD.",
  });
}
