import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export async function POST() {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const canAccessTutorPortal =
      ctx.role === "TUTOR" ||
      ctx.isAlsoTutor ||
      (ctx.isSuperAdmin && ctx.isSupportMode);

    if (!canAccessTutorPortal || !ctx.tenantId) {
      return NextResponse.json(
        { error: "Acesso restrito ao Portal do Tutor." },
        { status: 403 }
      );
    }

    const [directTutor, coTutorLinks] = await Promise.all([
      prisma.tutor.findFirst({
        where: { tenantId: ctx.tenantId, userId: ctx.userId },
        select: { id: true },
      }),
      prisma.coTutor.findMany({
        where: { tenantId: ctx.tenantId, userId: ctx.userId },
        select: { tutorId: true },
      }),
    ]);

    const tutorIds = Array.from(
      new Set([
        ...(directTutor ? [directTutor.id] : []),
        ...coTutorLinks.map((c) => c.tutorId),
      ])
    );

    if (tutorIds.length > 0) {
      await prisma.message.updateMany({
        where: {
          tenantId: ctx.tenantId,
          channel: "TUTOR_DIRECT",
          tutorId: { in: tutorIds },
          readByTutorAt: null,
          sender: { role: { not: "TUTOR" } },
        },
        data: {
          readByTutorAt: new Date(),
        },
      });
    }

    revalidatePath("/tutor");
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erro ao marcar respostas da creche como lidas:", err);
    return NextResponse.json(
      { error: "Erro interno ao atualizar leitura." },
      { status: 500 }
    );
  }
}
