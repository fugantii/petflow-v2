import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { getTvStatusData } from "@/lib/tv-data";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (ctx.role === "TUTOR" || !ctx.tenantId || !ctx.branchId) {
    return NextResponse.json(
      { error: "Sem permissão para acessar o Modo TV." },
      { status: 403 }
    );
  }

  const data = await getTvStatusData(ctx.tenantId, ctx.branchId);
  if (!data) {
    return NextResponse.json(
      { error: "Unidade ativa não encontrada." },
      { status: 404 }
    );
  }

  return NextResponse.json(data, { status: 200 });
  } catch (err) {
    console.error("Erro ao carregar status do Modo TV:", err);
    return NextResponse.json(
      { error: "Erro interno ao carregar dados da TV." },
      { status: 500 }
    );
  }
}
