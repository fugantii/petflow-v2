"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { canAccessBaths } from "@/lib/constants";
import { formatDateBR, normalizeTimeHHMM } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export interface BathActionResult {
  ok: boolean;
  message: string;
}

const createBathSchema = z.object({
  dogId: z.string().min(1, "Selecione um cão."),
  scheduledDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida."),
  scheduledTime: z.string().trim().min(1, "Informe o horário."),
  serviceType: z.string().trim().min(2, "Informe o serviço."),
  coatDetails: z.string().trim().max(500).optional(),
  price: z.coerce.number().min(0, "O valor não pode ser negativo."),
});

export async function createBathAppointmentAction(
  payload: z.infer<typeof createBathSchema>
): Promise<BathActionResult> {
  const ctx = await requireScopedAuthContext();
  if (
    ctx.role === "TUTOR" ||
    !canAccessBaths(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)
  ) {
    return { ok: false, message: "Sem permissão para agendar banhos." };
  }

  const parsed = createBathSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const data = parsed.data;
  const normalizedTime = normalizeTimeHHMM(data.scheduledTime);
  if (!normalizedTime) {
    return { ok: false, message: "Horário inválido. Use o formato HH:MM." };
  }

  const dog = await prisma.dog.findFirst({
    where: {
      id: data.dogId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      isActive: true,
    },
    include: {
      tutorLinks: {
        include: {
          tutor: {
            select: { id: true, name: true, exemptFromServiceFees: true },
          },
        },
        orderBy: [{ isPrimary: "desc" }],
      },
    },
  });

  if (!dog) {
    return { ok: false, message: "Cão não encontrado nesta filial." };
  }

  const primaryTutor = dog.tutorLinks[0]?.tutor;
  if (!primaryTutor) {
    return {
      ok: false,
      message: "Este cão não possui tutor vinculado. Vincule um tutor antes de agendar.",
    };
  }

  const effectivePrice = primaryTutor.exemptFromServiceFees ? 0 : data.price;

  await prisma.bathAppointment.create({
    data: {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      dogId: dog.id,
      tutorId: primaryTutor.id,
      scheduledDate: data.scheduledDate,
      scheduledTime: normalizedTime,
      serviceType: data.serviceType,
      coatDetails: data.coatDetails || null,
      price: effectivePrice,
      status: "SCHEDULED",
    },
  });

  revalidatePath("/dashboard/banhos");
  revalidatePath("/dashboard/tv");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `Banho agendado para ${dog.name} às ${normalizedTime}.`,
  };
}

export async function callBathToTvAction(
  bathId: string
): Promise<BathActionResult> {
  const ctx = await requireScopedAuthContext();
  if (
    ctx.role === "TUTOR" ||
    !canAccessBaths(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)
  ) {
    return { ok: false, message: "Sem permissão para chamar na TV." };
  }

  const bath = await prisma.bathAppointment.findFirst({
    where: {
      id: bathId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    include: { dog: { select: { name: true } } },
  });

  if (!bath) {
    return { ok: false, message: "Agendamento de banho não encontrado." };
  }

  if (bath.status !== "SCHEDULED") {
    return {
      ok: false,
      message: "Apenas banhos agendados podem ser chamados na TV.",
    };
  }

  await prisma.bathAppointment.update({
    where: { id: bath.id },
    data: {
      status: "CALLED_TO_TV",
      calledToTvAt: new Date(),
    },
  });

  revalidatePath("/dashboard/banhos");
  revalidatePath("/dashboard/tv");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `Chamado enviado para a TV do Pátio: ${bath.dog.name}!`,
  };
}

export async function startBathAction(bathId: string): Promise<BathActionResult> {
  const ctx = await requireScopedAuthContext();
  if (
    ctx.role === "TUTOR" ||
    !canAccessBaths(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)
  ) {
    return { ok: false, message: "Sem permissão para iniciar banho." };
  }

  const bath = await prisma.bathAppointment.findFirst({
    where: {
      id: bathId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    include: { dog: { select: { name: true } } },
  });

  if (!bath) {
    return { ok: false, message: "Agendamento de banho não encontrado." };
  }

  if (bath.status !== "CALLED_TO_TV" && bath.status !== "SCHEDULED") {
    return {
      ok: false,
      message: "Este banho não está aguardando início.",
    };
  }

  await prisma.bathAppointment.update({
    where: { id: bath.id },
    data: {
      status: "IN_PROGRESS",
      startedAt: new Date(),
    },
  });

  revalidatePath("/dashboard/banhos");
  revalidatePath("/dashboard/tv");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `Banho de ${bath.dog.name} iniciado! O chamado foi removido da TV.`,
  };
}

export async function completeBathAction(
  bathId: string
): Promise<BathActionResult> {
  const ctx = await requireScopedAuthContext();
  if (
    ctx.role === "TUTOR" ||
    !canAccessBaths(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)
  ) {
    return { ok: false, message: "Sem permissão para concluir banho." };
  }

  const bath = await prisma.bathAppointment.findFirst({
    where: {
      id: bathId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    include: {
      dog: { select: { id: true, name: true } },
      tutor: { select: { id: true, exemptFromServiceFees: true } },
    },
  });

  if (!bath) {
    return { ok: false, message: "Agendamento de banho não encontrado." };
  }

  if (bath.status !== "IN_PROGRESS") {
    return {
      ok: false,
      message:
        bath.status === "DONE"
          ? "Este banho já foi concluído."
          : "Inicie o banho antes de concluir.",
    };
  }

  const now = new Date();
  const refMarker = `[Banho:${bath.id}]`;
  const referenceMonth = bath.scheduledDate.slice(0, 7);
  const isExempt = bath.tutor.exemptFromServiceFees;

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.bathAppointment.updateMany({
      where: {
        id: bath.id,
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        status: "IN_PROGRESS",
      },
      data: {
        status: "DONE",
        completedAt: now,
      },
    });

    if (updated.count === 0) {
      return { alreadyProcessed: true };
    }

    const existingLedger = await tx.ledgerEntry.findFirst({
      where: {
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        category: "BATH",
        description: { contains: refMarker },
      },
      select: { id: true },
    });

    if (!existingLedger) {
      await tx.ledgerEntry.create({
        data: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          tutorId: bath.tutorId,
          dogId: bath.dogId,
          category: "BATH",
          description: `${bath.serviceType} — ${bath.dog.name} (${formatDateBR(bath.scheduledDate)}) ${refMarker}`,
          amount: isExempt ? 0 : bath.price,
          referenceMonth,
          status: isExempt ? "EXEMPT" : "OPEN",
        },
      });
    }

    return { alreadyProcessed: false };
  });

  if (result.alreadyProcessed) {
    return { ok: false, message: "Este banho já foi concluído." };
  }

  revalidatePath("/dashboard/banhos");
  revalidatePath("/dashboard/tv");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: isExempt
      ? `Banho de ${bath.dog.name} concluído! Lançamento isento (R$ 0,00) registrado.`
      : `Banho de ${bath.dog.name} concluído e lançado no financeiro!`,
  };
}

export async function cancelBathAction(
  bathId: string
): Promise<BathActionResult> {
  const ctx = await requireScopedAuthContext();
  if (
    ctx.role === "TUTOR" ||
    !canAccessBaths(ctx.role, ctx.jobRoles, ctx.isSuperAdmin)
  ) {
    return { ok: false, message: "Sem permissão para cancelar banho." };
  }

  const updated = await prisma.bathAppointment.updateMany({
    where: {
      id: bathId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      status: { in: ["REQUESTED", "SCHEDULED", "CALLED_TO_TV", "IN_PROGRESS"] },
    },
    data: {
      status: "CANCELED",
    },
  });

  if (updated.count === 0) {
    return {
      ok: false,
      message: "Não foi possível cancelar (banho já concluído ou inexistente).",
    };
  }

  revalidatePath("/dashboard/banhos");
  revalidatePath("/dashboard/pedidos");
  revalidatePath("/dashboard/tv");
  revalidatePath("/dashboard", "layout");
  revalidatePath("/tutor");

  return { ok: true, message: "Agendamento de banho cancelado." };
}
