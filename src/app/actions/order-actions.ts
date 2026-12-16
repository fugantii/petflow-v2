"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScopedAuthContext } from "@/lib/auth-context";
import { generateHotelContract } from "@/lib/contracts";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { normalizeTimeHHMM } from "@/lib/date";
import { calculateHotelStayBilling } from "@/lib/hotel-pricing";
import { prisma } from "@/lib/prisma";

export interface OrderActionResult {
  ok: boolean;
  message: string;
}

const approveHotelSchema = z.object({
  reservationId: z.string().min(1),
  dailyRate: z.coerce.number().min(0, "Diária inválida."),
});

export async function approveHotelReservationAction(
  payload: z.infer<typeof approveHotelSchema>
): Promise<OrderActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageOperationsAdmin(ctx)) {
    return { ok: false, message: "Sem permissão para aprovar reservas." };
  }

  const parsed = approveHotelSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const reservation = await prisma.hotelReservation.findFirst({
    where: {
      id: parsed.data.reservationId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      status: "PENDING",
    },
    include: {
      dog: { select: { name: true } },
      tutor: { select: { exemptFromServiceFees: true } },
      branch: {
        select: {
          hotelExtraHourRate: true,
          hotelExtraHourToleranceMinutes: true,
        },
      },
    },
  });

  if (!reservation) {
    return { ok: false, message: "Reserva pendente não encontrada." };
  }

  const effectiveRate = reservation.tutor.exemptFromServiceFees
    ? 0
    : parsed.data.dailyRate;
  const effectiveExtraHourRate = reservation.tutor.exemptFromServiceFees
    ? 0
    : reservation.branch.hotelExtraHourRate;

  const billing = calculateHotelStayBilling({
    checkInDate: reservation.checkInDate,
    checkInTime: reservation.expectedCheckInTime,
    checkOutDate: reservation.checkOutDate,
    checkOutTime: reservation.expectedCheckOutTime,
    dailyRate: effectiveRate,
    extraHourRate: effectiveExtraHourRate,
    toleranceMinutes: reservation.branch.hotelExtraHourToleranceMinutes,
  });

  await prisma.hotelReservation.update({
    where: { id: reservation.id },
    data: {
      status: "CONFIRMED",
      dailyRate: effectiveRate,
      extraHourRate: effectiveExtraHourRate,
      ...(billing.ok
        ? {
            estimatedDays: billing.days,
            estimatedExtraHours: billing.extraHours,
            dailyCapApplied: billing.dailyCapApplied,
          }
        : {}),
    },
  });

  await generateHotelContract({
    tenantId: ctx.tenantId,
    branchId: ctx.branchId,
    reservationId: reservation.id,
    createdByUserId: ctx.userId,
  });

  revalidatePath("/dashboard/pedidos");
  revalidatePath("/dashboard/presenca");
  revalidatePath("/dashboard/contratos");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard", "layout");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `Reserva de Hotel de ${reservation.dog.name} aprovada, confirmada e Contrato de Hospedagem gerado!`,
  };
}

export async function rejectHotelReservationAction(
  reservationId: string
): Promise<OrderActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageOperationsAdmin(ctx)) {
    return { ok: false, message: "Sem permissão para recusar reservas." };
  }

  const updated = await prisma.hotelReservation.updateMany({
    where: {
      id: reservationId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      status: "PENDING",
    },
    data: {
      status: "CANCELED",
    },
  });

  if (updated.count === 0) {
    return { ok: false, message: "Reserva pendente não encontrada." };
  }

  revalidatePath("/dashboard/pedidos");
  revalidatePath("/dashboard/presenca");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard", "layout");
  revalidatePath("/tutor");

  return { ok: true, message: "Reserva de Hotel recusada." };
}

const approveBathSchema = z.object({
  bathId: z.string().min(1),
  scheduledTime: z.string().trim().min(1, "Informe o horário do banho."),
  price: z.coerce.number().min(0, "O valor não pode ser negativo."),
});

export async function approveBathRequestAction(
  payload: z.infer<typeof approveBathSchema>
): Promise<OrderActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageOperationsAdmin(ctx)) {
    return { ok: false, message: "Sem permissão para aprovar banhos." };
  }

  const parsed = approveBathSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const normalizedTime = normalizeTimeHHMM(parsed.data.scheduledTime);
  if (!normalizedTime) {
    return { ok: false, message: "Horário inválido. Use HH:MM." };
  }

  const bath = await prisma.bathAppointment.findFirst({
    where: {
      id: parsed.data.bathId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      status: "REQUESTED",
    },
    include: {
      dog: { select: { name: true } },
      tutor: { select: { exemptFromServiceFees: true } },
    },
  });

  if (!bath) {
    return { ok: false, message: "Solicitação de banho não encontrada." };
  }

  const effectivePrice = bath.tutor.exemptFromServiceFees
    ? 0
    : parsed.data.price;

  await prisma.bathAppointment.update({
    where: { id: bath.id },
    data: {
      status: "SCHEDULED",
      scheduledTime: normalizedTime,
      price: effectivePrice,
    },
  });

  revalidatePath("/dashboard/pedidos");
  revalidatePath("/dashboard/banhos");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard", "layout");
  revalidatePath("/tutor");

  return {
    ok: true,
    message: `Banho de ${bath.dog.name} aprovado e agendado para ${normalizedTime}!`,
  };
}

export async function rejectBathRequestAction(
  bathId: string
): Promise<OrderActionResult> {
  const ctx = await requireScopedAuthContext();
  if (!canManageOperationsAdmin(ctx)) {
    return { ok: false, message: "Sem permissão para recusar banhos." };
  }

  const updated = await prisma.bathAppointment.updateMany({
    where: {
      id: bathId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      status: "REQUESTED",
    },
    data: {
      status: "CANCELED",
    },
  });

  if (updated.count === 0) {
    return { ok: false, message: "Solicitação de banho não encontrada." };
  }

  revalidatePath("/dashboard/pedidos");
  revalidatePath("/dashboard/banhos");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard", "layout");
  revalidatePath("/tutor");

  return { ok: true, message: "Solicitação de banho recusada." };
}
