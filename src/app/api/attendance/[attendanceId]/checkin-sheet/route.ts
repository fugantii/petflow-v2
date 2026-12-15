import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { getStaffCheckinSheet } from "@/lib/checkin-sheet";
import { isManagementRole } from "@/lib/constants";
import { evaluateCheckoutLateFee } from "@/lib/late-fee";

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

  return NextResponse.json(
    {
      ...sheet,
      lateFeePreview,
      canWaiveLateFee,
    },
    { status: 200 }
  );
  } catch (err) {
    console.error("Erro ao carregar ficha de check-in:", err);
    return NextResponse.json(
      { error: "Erro interno ao carregar ficha de check-in." },
      { status: 500 }
    );
  }
}
