import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import {
  formatShortDateBR,
  getSaoPauloTodayDateString,
  normalizeTimeHHMM,
} from "@/lib/date";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const createBathAppointmentSchema = z.object({
  dogId: z.string().trim().min(1, "Selecione um cão."),
  scheduledDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida (YYYY-MM-DD).")
    .optional(),
  scheduledTime: z.string().trim().optional(),
  preferredPeriod: z.string().trim().optional(),
  serviceName: z.string().trim().min(2).optional(),
  serviceType: z.string().trim().min(2).optional(),
  price: z.coerce.number().min(0, "O valor não pode ser negativo."),
  notes: z.string().trim().max(500).optional(),
  coatDetails: z.string().trim().max(500).optional(),
  notifyTutor: z.boolean().optional(),
  allowDuplicate: z.boolean().optional(),
});

function formatCurrencyBR(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function resolveScheduledTime(
  scheduledTime?: string,
  preferredPeriod?: string
): string {
  const normalized = normalizeTimeHHMM(scheduledTime);
  if (normalized) return normalized;

  const period = (preferredPeriod ?? "").toLowerCase();
  if (period.includes("tarde")) return "14:00";
  if (period.includes("manh")) return "09:30";
  return "10:00";
}

export async function POST(request: Request) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!canManageOperationsAdmin(ctx)) {
      return NextResponse.json(
        {
          error:
            "Acesso negado. Apenas Administradores, Gerentes ou Administrativo podem agendar banhos diretamente.",
        },
        { status: 403 }
      );
    }

    if (!ctx.tenantId || !ctx.branchId) {
      return NextResponse.json(
        { error: "Selecione uma filial ativa para agendar um banho." },
        { status: 400 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Corpo da requisição inválido." },
        { status: 400 }
      );
    }

    const parsed = createBathAppointmentSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const resolvedServiceName = (data.serviceName ?? data.serviceType ?? "").trim();
    if (resolvedServiceName.length < 2) {
      return NextResponse.json(
        { error: "Selecione ou informe o serviço de banho." },
        { status: 400 }
      );
    }

    const scheduledDate = data.scheduledDate ?? getSaoPauloTodayDateString();
    const scheduledTime = resolveScheduledTime(
      data.scheduledTime,
      data.preferredPeriod
    );
    const resolvedNotes = (data.coatDetails ?? data.notes ?? "").trim() || null;

    const { tenantId, branchId } = ctx;

    const dog = await prisma.dog.findFirst({
      where: {
        id: data.dogId,
        tenantId,
        branchId,
        isActive: true,
      },
      include: {
        tutorLinks: {
          include: {
            tutor: {
              select: {
                id: true,
                name: true,
                exemptFromServiceFees: true,
              },
            },
          },
          orderBy: [{ isPrimary: "desc" }],
        },
      },
    });

    if (!dog) {
      return NextResponse.json(
        { error: "Cão não encontrado nesta filial." },
        { status: 404 }
      );
    }

    const primaryTutor = dog.tutorLinks[0]?.tutor;
    if (!primaryTutor) {
      return NextResponse.json(
        {
          error:
            "Este cão não possui tutor vinculado. Vincule um tutor antes de agendar.",
        },
        { status: 400 }
      );
    }

    if (data.allowDuplicate !== true) {
      const existingActive = await prisma.bathAppointment.findFirst({
        where: {
          tenantId,
          branchId,
          dogId: dog.id,
          scheduledDate,
          status: { not: "CANCELED" },
        },
        select: { id: true, scheduledTime: true, serviceType: true },
      });

      if (existingActive) {
        return NextResponse.json(
          {
            error: `Este cão já possui um banho agendado para ${formatShortDateBR(
              scheduledDate
            )}. Deseja agendar outro mesmo assim?`,
            requiresDuplicateConfirmation: true,
          },
          { status: 409 }
        );
      }
    }

    const effectivePrice = primaryTutor.exemptFromServiceFees ? 0 : data.price;

    const appointment = await prisma.$transaction(async (tx) => {
      const created = await tx.bathAppointment.create({
        data: {
          tenantId,
          branchId,
          dogId: dog.id,
          tutorId: primaryTutor.id,
          scheduledDate,
          scheduledTime,
          serviceType: resolvedServiceName,
          coatDetails: resolvedNotes,
          price: effectivePrice,
          status: "SCHEDULED",
        },
      });

      if (data.notifyTutor !== false) {
        await tx.message.create({
          data: {
            tenantId,
            branchId,
            channel: "TUTOR_DIRECT",
            tutorId: primaryTutor.id,
            senderUserId: ctx.userId,
            senderName: ctx.name,
            content: `Banho agendado pela equipe para ${dog.name} em ${formatShortDateBR(
              scheduledDate
            )} (${resolvedServiceName} — ${formatCurrencyBR(effectivePrice)}).`,
            readByStaffAt: new Date(),
            readByTutorAt: null,
          },
        });
      }

      return created;
    });

    revalidatePath("/dashboard/banhos");
    revalidatePath("/dashboard/pedidos");
    revalidatePath("/dashboard/tv");
    revalidatePath("/dashboard/financeiro");
    revalidatePath("/tutor");

    return NextResponse.json(
      {
        ok: true,
        message: "Banho agendado e enviado para a Agenda de Banhos!",
        appointment: {
          id: appointment.id,
          dogId: appointment.dogId,
          scheduledDate: appointment.scheduledDate,
          scheduledTime: appointment.scheduledTime,
          serviceType: appointment.serviceType,
          price: Number(appointment.price),
          status: appointment.status,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/bath-appointments] Erro inesperado:", error);
    return NextResponse.json(
      { error: "Erro interno ao agendar banho." },
      { status: 500 }
    );
  }
}
