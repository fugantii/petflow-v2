import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { generateHotelContract } from "@/lib/contracts";
import { buildSaoPauloDateTime, formatDateBR, normalizeTimeHHMM } from "@/lib/date";
import { calculateHotelStayBilling } from "@/lib/hotel-pricing";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const createHotelReservationSchema = z.object({
  tutorId: z.string().min(1, "Selecione o tutor responsável."),
  dogIds: z
    .array(z.string().min(1))
    .min(1, "Selecione pelo menos um cão para a reserva."),
  checkInDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de check-in inválida."),
  checkOutDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de check-out inválida."),
  expectedCheckInTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Horário de entrada inválido (HH:mm).")
    .default("09:00"),
  expectedCheckOutTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Horário de saída inválido (HH:mm).")
    .default("09:00"),
  dailyRate: z.coerce.number().min(0, "Valor da diária inválido.").optional(),
  notes: z.string().trim().max(1000).optional(),
});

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
            "Acesso negado. Apenas Administradores, Gerentes ou Administrativo podem criar reservas de hotel.",
        },
        { status: 403 }
      );
    }

    if (!ctx.tenantId || !ctx.branchId) {
      return NextResponse.json(
        { error: "Selecione uma filial ativa para criar a reserva." },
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

    const parsed = createHotelReservationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const { tutorId, checkInDate, checkOutDate, notes } = parsed.data;
    const expectedCheckInTime =
      normalizeTimeHHMM(parsed.data.expectedCheckInTime) ?? "09:00";
    const expectedCheckOutTime =
      normalizeTimeHHMM(parsed.data.expectedCheckOutTime) ?? "09:00";
    const uniqueDogIds = Array.from(new Set(parsed.data.dogIds));

    if (checkOutDate < checkInDate) {
      return NextResponse.json(
        {
          error:
            "A data de check-out deve ser igual ou posterior à data de check-in.",
        },
        { status: 400 }
      );
    }

    const { tenantId, branchId } = ctx;

    const [branch, tutor] = await Promise.all([
      prisma.branch.findFirst({
        where: { id: branchId, tenantId },
        select: {
          id: true,
          defaultHotelDailyRate: true,
          hotelExtraHourRate: true,
          hotelExtraHourToleranceMinutes: true,
          maxHotelCapacity: true,
        },
      }),
      prisma.tutor.findFirst({
        where: {
          id: tutorId,
          tenantId,
          OR: [
            { branchId },
            { isStaffOrPartnerBenefit: true },
            {
              dogLinks: {
                some: {
                  dog: { tenantId, branchId, isActive: true },
                },
              },
            },
          ],
        },
        select: {
          id: true,
          name: true,
          exemptFromServiceFees: true,
          dogLinks: {
            where: {
              dogId: { in: uniqueDogIds },
              dog: {
                tenantId,
                branchId,
                isActive: true,
              },
            },
            include: {
              dog: {
                select: { id: true, name: true },
              },
            },
          },
        },
      }),
    ]);

    if (!branch) {
      return NextResponse.json(
        { error: "Filial ativa não encontrada." },
        { status: 404 }
      );
    }

    if (!tutor) {
      return NextResponse.json(
        { error: "Tutor não encontrado nesta unidade." },
        { status: 404 }
      );
    }

    if (tutor.dogLinks.length !== uniqueDogIds.length) {
      return NextResponse.json(
        {
          error:
            "Um ou mais cães selecionados não estão ativos nesta filial ou não pertencem ao tutor informado.",
        },
        { status: 400 }
      );
    }

    const checkInAt = buildSaoPauloDateTime(checkInDate, expectedCheckInTime);
    const checkOutAt = buildSaoPauloDateTime(checkOutDate, expectedCheckOutTime);

    const effectiveRate = tutor.exemptFromServiceFees
      ? 0
      : typeof parsed.data.dailyRate === "number" &&
          Number.isFinite(parsed.data.dailyRate)
        ? parsed.data.dailyRate
        : Number(branch.defaultHotelDailyRate);

    const effectiveExtraHourRate = tutor.exemptFromServiceFees
      ? 0
      : branch.hotelExtraHourRate;

    const billing = calculateHotelStayBilling({
      checkInDate,
      checkInTime: expectedCheckInTime,
      checkOutDate,
      checkOutTime: expectedCheckOutTime,
      dailyRate: effectiveRate,
      extraHourRate: effectiveExtraHourRate,
      toleranceMinutes: branch.hotelExtraHourToleranceMinutes,
    });

    if (!billing.ok) {
      return NextResponse.json({ error: billing.error }, { status: 400 });
    }

    // Verifica conflito de reserva para os mesmos cães no período
    const overlapping = await prisma.hotelReservation.findMany({
      where: {
        tenantId,
        branchId,
        status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
        checkInDate: { lte: checkOutAt },
        checkOutDate: { gte: checkInAt },
      },
      select: {
        id: true,
        dogId: true,
        checkInDate: true,
        checkOutDate: true,
        dog: { select: { name: true } },
      },
    });

    const dogConflicts = overlapping.filter((r) =>
      uniqueDogIds.includes(r.dogId)
    );
    if (dogConflicts.length > 0) {
      const conflictDetails = dogConflicts
        .map(
          (c) =>
            `${c.dog.name} (${formatDateBR(c.checkInDate)} a ${formatDateBR(c.checkOutDate)})`
        )
        .join(", ");
      return NextResponse.json(
        {
          error: `Já existe reserva ativa no período para: ${conflictDetails}.`,
        },
        { status: 409 }
      );
    }

    const occupiedDogIds = new Set(overlapping.map((r) => r.dogId));
    const currentOccupancy = occupiedDogIds.size;
    const afterOccupancy = currentOccupancy + uniqueDogIds.length;

    const createdReservations = await prisma.$transaction(async (tx) => {
      const list: { id: string; dogId: string }[] = [];
      for (const dogId of uniqueDogIds) {
        const created = await tx.hotelReservation.create({
          data: {
            tenantId,
            branchId,
            dogId,
            tutorId: tutor.id,
            checkInDate: checkInAt,
            checkOutDate: checkOutAt,
            expectedCheckInTime,
            expectedCheckOutTime,
            estimatedDays: billing.days,
            estimatedExtraHours: billing.extraHours,
            dailyRate: effectiveRate,
            extraHourRate: billing.extraHourRate,
            dailyCapApplied: billing.dailyCapApplied,
            status: "CONFIRMED",
            notes: notes || null,
          },
          select: { id: true, dogId: true },
        });
        list.push(created);
      }
      return list;
    });

    const generatedContracts: { id: string; title: string }[] = [];
    for (const res of createdReservations) {
      const contract = await generateHotelContract({
        tenantId,
        branchId,
        reservationId: res.id,
        createdByUserId: ctx.userId,
      });
      if (contract) {
        generatedContracts.push({ id: contract.id, title: contract.title });
      }
    }

    revalidatePath("/dashboard/pedidos");
    revalidatePath("/dashboard/presenca");
    revalidatePath("/dashboard/contratos");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard", "layout");
    revalidatePath("/tutor");

    const dogNames = tutor.dogLinks.map((l) => l.dog.name).join(", ");
    return NextResponse.json(
      {
        ok: true,
        message: `Reserva confirmada para ${dogNames} e Contrato de Hospedagem gerado para assinatura no Portal do Tutor!`,
        reservations: createdReservations,
        generatedContracts,
        occupancy: {
          current: currentOccupancy,
          after: afterOccupancy,
          maxHotelCapacity: branch.maxHotelCapacity,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Erro ao criar reserva de hotel:", err);
    return NextResponse.json(
      { error: "Erro interno ao criar reserva de hotel." },
      { status: 500 }
    );
  }
}
