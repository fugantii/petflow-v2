import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

const markReadSchema = z.object({
  tutorId: z.string().min(1, "tutorId é obrigatório."),
});

export async function POST(request: Request) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if ((ctx.role === "TUTOR" && !ctx.isSuperAdmin) || !ctx.tenantId || !ctx.branchId) {
      return NextResponse.json(
        { error: "Sem permissão para marcar mensagens como lidas." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = markReadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const { tutorId } = parsed.data;

    await prisma.message.updateMany({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        channel: "TUTOR_DIRECT",
        tutorId,
        readByStaffAt: null,
        sender: { role: "TUTOR" },
      },
      data: {
        readByStaffAt: new Date(),
      },
    });

    const unreadCount = await prisma.message.count({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        channel: "TUTOR_DIRECT",
        tutorId: { not: null },
        readByStaffAt: null,
        sender: { role: "TUTOR" },
      },
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/mensagens");

    return NextResponse.json({ ok: true, unreadCount });
  } catch (err) {
    console.error("Erro ao marcar mensagens como lidas:", err);
    return NextResponse.json(
      { error: "Erro interno ao marcar mensagens como lidas." },
      { status: 500 }
    );
  }
}
