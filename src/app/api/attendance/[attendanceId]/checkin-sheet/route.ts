import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { getStaffCheckinSheet } from "@/lib/checkin-sheet";
import { isManagementRole } from "@/lib/constants";
import { calculateHotelStayBilling } from "@/lib/hotel-pricing";
import { evaluateCheckoutLateFee } from "@/lib/late-fee";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ attendanceId: string }> }
) {
  try {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (ctx.role === "TUTOR" || !ctx.tenantId || !ctx.branchId) {
    return NextResponse.json(
      { error: "Sem permissão para acessar a ficha operacional." },
      { status: 403 }
    );
  }

  const { attendanceId } = await context.params;
  const sheet = await getStaffCheckinSheet(
    attendanceId,
    ctx.tenantId,
    ctx.branchId
  );

  if (!sheet) {
    return NextResponse.json(
      { error: "Ficha de check-in não encontrada nesta filial." },
      { status: 404 }
    );
  }

  const lateFeePreview =
    sheet.attendance.status === "PRESENT"
      ? await evaluateCheckoutLateFee({
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          dogId: sheet.dog.id,
        })
      : null;

  const canWaiveLateFee = isManagementRole(
    ctx.role,
    ctx.jobRoles,
    ctx.isSuperAdmin
  );

  let hotelBillingPreview: ReturnType<typeof calculateHotelStayBilling> | null =
    null;
  if (
    sheet.attendance.status === "PRESENT" &&
    sheet.attendance.modality === "HOTEL" &&
    sheet.attendance.checkInAt
  ) {
    const [branch, reservation, tutorLink] = await Promise.all([
      prisma.branch.findFirst({
        where: { id: ctx.branchId, tenantId: ctx.tenantId },
        select: {
          defaultHotelDailyRate: true,
          hotelExtraHourRate: true,
          hotelExtraHourToleranceMinutes: true,
        },
      }),
      prisma.hotelReservation.findFirst({
        where: {
          tenantId: ctx.tenantId,
          branchId: ctx.branchId,
          dogId: sheet.dog.id,
          status: { in: ["CHECKED_IN", "CONFIRMED"] },
        },
        orderBy: { checkInDate: "desc" },
        select: { dailyRate: true, extraHourRate: true },
      }),
      prisma.dogTutorLink.findFirst({
        where: { tenantId: ctx.tenantId, dogId: sheet.dog.id },
        orderBy: [{ isPrimary: "desc" }],
        select: { tutor: { select: { exemptFromServiceFees: true } } },
      }),
    ]);

    const isExempt = Boolean(tutorLink?.tutor.exemptFromServiceFees);
    const dailyRate = isExempt
      ? 0
      : Number(
          reservation?.dailyRate ?? branch?.defaultHotelDailyRate ?? 140
        );
    const extraHourRate = isExempt
      ? 0
      : Number(reservation?.extraHourRate ?? branch?.hotelExtraHourRate ?? 25);
    const toleranceMinutes = branch?.hotelExtraHourToleranceMinutes ?? 15;

    hotelBillingPreview = calculateHotelStayBilling({
      startDateTime: new Date(sheet.attendance.checkInAt),
      endDateTime: new Date(),
      dailyRate,
      extraHourRate,
      toleranceMinutes,
    });
  }

  return NextResponse.json(
    {
      ...sheet,
      lateFeePreview,
      hotelBillingPreview,
      canWaiveLateFee,
    },
    { status: 200, headers: { "Cache-Control": "private, no-store" } }
  );
  } catch (err) {
    console.error("Erro ao carregar ficha de check-in:", err);
    return NextResponse.json(
      { error: "Erro interno ao carregar ficha de check-in." },
      { status: 500 }
    );
  }
}
