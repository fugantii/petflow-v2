import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { getStaffCheckinSheet } from "@/lib/checkin-sheet";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ attendanceId: string }> }
) {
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

  return NextResponse.json(sheet, { status: 200 });
}
