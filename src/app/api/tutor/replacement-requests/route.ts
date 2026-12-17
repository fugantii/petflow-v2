import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import {
  formatDateBR,
  getSaoPauloTodayDateString,
  getWeekdayFromDateString,
} from "@/lib/date";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  dogId: z.string().min(1, "Selecione um cão."),
  creditId: z.string().min(1).optional(),
  requestedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida. Use o formato YYYY-MM-DD."),
  tutorNote: z.string().trim().max(500).optional(),
});

export async function POST(request: Request) {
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
        { error: "Sem permissão para solicitar reposição." },
        { status: 403 }
      );
    }

    const json = await request.json().catch(() => null);
    const parsed = requestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const { dogId, creditId, requestedDate } = parsed.data;
    const tutorNote = parsed.data.tutorNote?.trim() || null;

    // Resolve tutores vinculados ao usuário logado (proteção contra IDOR)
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

    if (tutorIds.length === 0) {
      return NextResponse.json(
        { error: "Perfil de tutor não encontrado." },
        { status: 403 }
      );
    }

    // Confirma vínculo real do usuário com o cão
    const dogLink = await prisma.dogTutorLink.findFirst({
      where: {
        tenantId: ctx.tenantId,
        dogId,
        tutorId: { in: tutorIds },
        dog: { isActive: true },
      },
      include: {
        dog: {
          select: {
            id: true,
            name: true,
            branchId: true,
            fixedWeekdays: true,
          },
        },
      },
    });

    if (!dogLink) {
      return NextResponse.json(
        { error: "Cão não encontrado ou sem vínculo com seu perfil." },
        { status: 403 }
      );
    }

    const dog = dogLink.dog;
    const now = new Date();
    const todaySP = getSaoPauloTodayDateString(now);

    if (requestedDate < todaySP) {
      return NextResponse.json(
        { error: "Escolha uma data a partir de hoje." },
        { status: 400 }
      );
    }

    const weekday = getWeekdayFromDateString(requestedDate);
    if (weekday === 0) {
      return NextResponse.json(
        { error: "A creche não funciona aos domingos. Escolha outro dia útil deste mês." },
        { status: 400 }
      );
    }

    if (dog.fixedWeekdays.includes(weekday)) {
      return NextResponse.json(
        {
          error: `${dog.name} já frequenta a creche neste dia da semana pelo plano fixo. Escolha outro dia do mês.`,
        },
        { status: 400 }
      );
    }

    const requestedMonth = requestedDate.slice(0, 7);

    // Busca crédito AVAILABLE válido para o cão/tutor dentro do mês da data solicitada
    const credit = await prisma.replacementCredit.findFirst({
      where: {
        ...(creditId ? { id: creditId } : {}),
        tenantId: ctx.tenantId,
        branchId: dog.branchId,
        dogId: dog.id,
        tutorId: { in: tutorIds },
        status: "AVAILABLE",
        referenceMonth: requestedMonth,
        expiresAt: { gte: now },
      },
      orderBy: { createdAt: "asc" },
    });

    if (!credit) {
      return NextResponse.json(
        {
          error:
            "Nenhum crédito de reposição disponível para este cão no mês da data escolhida.",
        },
        { status: 400 }
      );
    }

    // Verifica conflito de solicitação ou presença já marcada para a mesma data
    const [existingReq, existingAtt] = await Promise.all([
      prisma.replacementRequest.findFirst({
        where: {
          tenantId: ctx.tenantId,
          branchId: dog.branchId,
          dogId: dog.id,
          requestedDate,
          status: { in: ["PENDING", "APPROVED"] },
        },
        select: { id: true },
      }),
      prisma.attendance.findFirst({
        where: {
          tenantId: ctx.tenantId,
          branchId: dog.branchId,
          dogId: dog.id,
          date: requestedDate,
          status: { in: ["EXPECTED", "PRESENT"] },
        },
        select: { id: true },
      }),
    ]);

    if (existingReq || existingAtt) {
      return NextResponse.json(
        {
          error: `Já existe uma presença ou solicitação de reposição para ${dog.name} em ${formatDateBR(requestedDate)}.`,
        },
        { status: 409 }
      );
    }

    const createdRequest = await prisma.$transaction(async (tx) => {
      const locked = await tx.replacementCredit.updateMany({
        where: { id: credit.id, status: "AVAILABLE" },
        data: { status: "RESERVED" },
      });

      if (locked.count === 0) {
        throw new Error("CREDIT_ALREADY_RESERVED");
      }

      const reqRow = await tx.replacementRequest.create({
        data: {
          tenantId: ctx.tenantId!,
          branchId: dog.branchId,
          creditId: credit.id,
          dogId: dog.id,
          tutorId: credit.tutorId,
          requestedByUserId: ctx.userId,
          requestedDate,
          tutorNote,
          status: "PENDING",
        },
      });

      await tx.message.create({
        data: {
          tenantId: ctx.tenantId!,
          branchId: dog.branchId,
          channel: "TUTOR_DIRECT",
          tutorId: credit.tutorId,
          senderUserId: ctx.userId,
          senderName: ctx.name,
          content: `Solicitação de reposição para ${dog.name} em ${formatDateBR(requestedDate)}${tutorNote ? ` — Obs.: "${tutorNote}"` : ""}.`,
          readByStaffAt: null,
          readByTutorAt: new Date(),
        },
      });

      return reqRow;
    });

    revalidatePath("/tutor");
    revalidatePath("/dashboard/pedidos");
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/mensagens");

    return NextResponse.json({
      ok: true,
      id: createdRequest.id,
      message: `Solicitação de reposição para ${dog.name} em ${formatDateBR(requestedDate)} enviada para aprovação!`,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "CREDIT_ALREADY_RESERVED") {
      return NextResponse.json(
        { error: "Este crédito acabou de ser reservado. Atualize a página." },
        { status: 409 }
      );
    }
    console.error("Erro ao solicitar reposição:", err);
    return NextResponse.json(
      { error: "Erro interno ao enviar solicitação de reposição." },
      { status: 500 }
    );
  }
}
