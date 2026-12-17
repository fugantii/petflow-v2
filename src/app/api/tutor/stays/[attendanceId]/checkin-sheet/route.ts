import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { getTutorCheckinSheet } from "@/lib/checkin-sheet";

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

  const canAccessTutorPortal =
    ctx.role === "TUTOR" ||
    ctx.isAlsoTutor ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!canAccessTutorPortal || !ctx.tenantId) {
    return NextResponse.json(
      { error: "Acesso restrito ao Portal do Tutor." },
      { status: 403 }
    );
  }

  const { attendanceId } = await context.params;
  const result = await getTutorCheckinSheet(
    attendanceId,
    ctx.tenantId,
    ctx.userId
  );

  if (result.status === "forbidden") {
    return NextResponse.json(
      { error: "Você não possui vínculo com este cão." },
      { status: 403 }
    );
  }

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "Ficha de hospedagem não encontrada." },
      { status: 404 }
    );
  }

  return NextResponse.json(result.data, {
    status: 200,
    headers: { "Cache-Control": "private, no-store" },
  });
  } catch (err) {
    console.error("Erro ao consultar ficha de hospedagem do tutor:", err);
    return NextResponse.json(
      { error: "Erro interno ao carregar ficha de hospedagem." },
      { status: 500 }
    );
  }
}
