import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import {
  getTenantNescauFlags,
  resolveNescauAccess,
} from "@/lib/nescau-features";
import {
  runDailyBranchAnalysis,
  runWeeklyMarketRadar,
} from "@/lib/nescau-proactive";
import { canManageFinancialAndHR } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const runSchema = z.object({
  action: z
    .enum(["run_daily", "run_market_radar", "run_all"])
    .default("run_all"),
});

export async function POST(request: Request) {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    if (!ctx.tenantId || !ctx.branchId) {
      return NextResponse.json(
        { error: "Unidade ativa não identificada." },
        { status: 400 }
      );
    }
    if (!canManageFinancialAndHR(ctx)) {
      return NextResponse.json(
        {
          error:
            "Apenas administradores e gerentes podem executar a Central Proativa da nescAU.",
        },
        { status: 403 }
      );
    }

    const nescauFlags = await getTenantNescauFlags(ctx.tenantId);
    const nescauAccess = resolveNescauAccess(nescauFlags, ctx);
    if (!nescauAccess.canUseProactive) {
      return NextResponse.json(
        { error: "A Central Proativa da nescAU não está habilitada no plano desta unidade." },
        { status: 403 }
      );
    }

    let bodyRaw: unknown = {};
    try {
      bodyRaw = await request.json();
    } catch {
      bodyRaw = {};
    }

    const parsed = runSchema.safeParse(bodyRaw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parâmetro de ação inválido." },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    if (action === "run_market_radar" && !nescauAccess.canUseMarketRadar) {
      return NextResponse.json(
        { error: "O Radar de Mercado (Google) não está habilitado no plano desta unidade." },
        { status: 403 }
      );
    }

    const now = new Date();

    const daily =
      action === "run_daily" || action === "run_all"
        ? await runDailyBranchAnalysis(ctx.tenantId, ctx.branchId, now)
        : null;

    const marketRadar =
      nescauAccess.canUseMarketRadar &&
      (action === "run_market_radar" || action === "run_all")
        ? await runWeeklyMarketRadar(ctx.tenantId, ctx.branchId, {
            force: action === "run_market_radar",
            now,
          })
        : null;

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/inteligencia");

    return NextResponse.json(
      {
        ok: true,
        daily,
        marketRadar,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Erro ao executar análise proativa nescAU:", err);
    return NextResponse.json(
      { error: "Erro interno ao executar análise proativa da nescAU." },
      { status: 500 }
    );
  }
}
