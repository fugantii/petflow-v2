import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { formatDateBR } from "@/lib/date";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!ctx.tenantId || !ctx.branchId || !canManageOperationsAdmin(ctx)) {
      return NextResponse.json(
        { error: "Sem permissão para aprovar solicitações de reposição." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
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
          dog: {
            select: {
              id: true,
              name: true,
              hasBreakfast: true,
              hasLunch: true,
              hasDinner: true,
            },
          },
          credit: {
            select: { id: true, status: true },
          },
        },
      });

      if (!reqRow) {
        return { error: "Solicitação pendente não encontrada.", status: 404 as const };
      }

      const existingAtt = await tx.attendance.findFirst({
        where: {
          tenantId: ctx.tenantId!,
          branchId: ctx.branchId!,
          dogId: reqRow.dogId,
          date: reqRow.requestedDate,
        },
        orderBy: { checkInAt: "desc" },
      });

      if (
        existingAtt &&
        (existingAtt.status === "PRESENT" || existingAtt.status === "CHECKED_OUT")
      ) {
        return {
          error: `${reqRow.dog.name} já possui presença registrada em ${formatDateBR(reqRow.requestedDate)}.`,
          status: 409 as const,
        };
      }

      const attendance = existingAtt
        ? await tx.attendance.update({
            where: { id: existingAtt.id },
            data: {
              status: "EXPECTED",
              modality: "REPLACEMENT",
              absenceJustified: false,
              absenceReason: null,
              replacementGranted: false,
            },
          })
        : await tx.attendance.create({
            data: {
              tenantId: ctx.tenantId!,
              branchId: ctx.branchId!,
              dogId: reqRow.dogId,
              date: reqRow.requestedDate,
              status: "EXPECTED",
              modality: "REPLACEMENT",
              breakfastEnabled: reqRow.dog.hasBreakfast,
              lunchEnabled: reqRow.dog.hasLunch,
              dinnerEnabled: reqRow.dog.hasDinner,
            },
          });

      await tx.replacementRequest.update({
        where: { id: reqRow.id },
        data: {
          status: "APPROVED",
          reviewedByUserId: ctx.userId,
          reviewedAt: now,
          scheduledAttendanceId: attendance.id,
        },
      });

      await tx.replacementCredit.update({
        where: { id: reqRow.creditId },
        data: { status: "USED" },
      });

      await tx.message.create({
        data: {
          tenantId: ctx.tenantId!,
          branchId: ctx.branchId!,
          channel: "TUTOR_DIRECT",
          tutorId: reqRow.tutorId,
          senderUserId: ctx.userId,
          senderName: ctx.name,
          content: `Reposição de ${reqRow.dog.name} aprovada para ${formatDateBR(reqRow.requestedDate)}! Aguardamos vocês na creche.`,
          readByStaffAt: now,
          readByTutorAt: null,
        },
      });

      return {
        ok: true as const,
        dogName: reqRow.dog.name,
        requestedDate: reqRow.requestedDate,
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
    revalidatePath("/dashboard/checkin");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard", "layout");
    revalidatePath("/dashboard/mensagens");
    revalidatePath("/tutor");

    return NextResponse.json({
      ok: true,
      message: `Reposição de ${result.dogName} aprovada para ${formatDateBR(result.requestedDate)}!`,
    });
  } catch (err) {
    console.error("Erro ao aprovar reposição:", err);
    return NextResponse.json(
      { error: "Erro interno ao aprovar solicitação de reposição." },
      { status: 500 }
    );
  }
}
