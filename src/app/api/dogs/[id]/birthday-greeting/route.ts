import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function getSaoPauloYearAndBirthParts(birthDate: Date, now = new Date()) {
  const currentYear = Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
    }).format(now)
  );
  const birthYear = Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
    }).format(birthDate)
  );
  return {
    currentYear,
    turningAge: Math.max(0, currentYear - birthYear),
  };
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!canManageOperationsAdmin(ctx)) {
      return NextResponse.json(
        { error: "Sem permissão para enviar mensagens de parabéns." },
        { status: 403 }
      );
    }

    if (!ctx.tenantId || !ctx.branchId) {
      return NextResponse.json(
        { error: "Unidade ativa não identificada." },
        { status: 400 }
      );
    }

    const { id: dogId } = await context.params;
    const dog = await prisma.dog.findFirst({
      where: {
        id: dogId,
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        birthDate: true,
        lastBirthdayGreetingYear: true,
        tutorLinks: {
          orderBy: { isPrimary: "desc" },
          take: 1,
          select: {
            tutor: {
              select: { id: true, name: true },
            },
          },
        },
      },
    });

    if (!dog) {
      return NextResponse.json(
        { error: "Cão não encontrado nesta filial." },
        { status: 404 }
      );
    }

    const primaryTutor = dog.tutorLinks[0]?.tutor ?? null;
    if (!primaryTutor) {
      return NextResponse.json(
        { error: "Este cão não possui tutor principal vinculado." },
        { status: 400 }
      );
    }

    const now = new Date();
    const { currentYear, turningAge } = dog.birthDate
      ? getSaoPauloYearAndBirthParts(dog.birthDate, now)
      : {
          currentYear: Number(
            new Intl.DateTimeFormat("en-CA", {
              timeZone: "America/Sao_Paulo",
              year: "numeric",
            }).format(now)
          ),
          turningAge: 0,
        };

    if (dog.lastBirthdayGreetingYear === currentYear) {
      return NextResponse.json(
        {
          ok: true,
          alreadySent: true,
          year: currentYear,
          message: `Parabéns de ${currentYear} já foi enviado para ${dog.name}.`,
        },
        { status: 200 }
      );
    }

    const tenantName = ctx.tenant?.name ?? "PetFlow";
    const ageSnippet =
      turningAge > 0
        ? ` pelos ${turningAge} ${turningAge === 1 ? "aninho" : "aninhos"}`
        : "";

    const greetingContent = `🎉 Hoje é dia de festa na ${tenantName}! Toda a nossa equipe deseja muitas lambidas, petiscos e brincadeiras para o(a) ${dog.name}${ageSnippet}! 🐾🎂`;

    await prisma.$transaction(async (tx) => {
      await tx.message.create({
        data: {
          tenantId: ctx.tenantId!,
          branchId: ctx.branchId!,
          channel: "TUTOR_DIRECT",
          tutorId: primaryTutor.id,
          senderUserId: ctx.userId,
          senderName: ctx.name,
          content: greetingContent,
          readByStaffAt: now,
          readByTutorAt: null,
        },
      });

      await tx.dog.update({
        where: { id: dog.id },
        data: { lastBirthdayGreetingYear: currentYear },
      });
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/inteligencia");
    revalidatePath("/dashboard/mensagens");
    revalidatePath("/tutor");

    return NextResponse.json(
      {
        ok: true,
        alreadySent: false,
        year: currentYear,
        message: `Parabéns enviado no Portal para o tutor de ${dog.name}!`,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Erro ao enviar parabéns do cão:", err);
    return NextResponse.json(
      { error: "Erro interno ao enviar parabéns." },
      { status: 500 }
    );
  }
}
