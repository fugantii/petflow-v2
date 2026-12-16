import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { computeMonthlyBillingPreview } from "@/lib/monthly-billing";
import { canManageFinancialAndHR } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const previewSchema = z.object({
  referenceMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Competência inválida (use AAAA-MM)."),
});

export async function POST(request: Request) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.tenantId || !ctx.branchId) {
    return NextResponse.json(
      { error: "Sessão ou filial ativa não encontrada." },
      { status: 401 }
    );
  }

  if (!canManageFinancialAndHR(ctx)) {
    return NextResponse.json(
      { error: "Sem permissão para pré-visualizar mensalidades." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = previewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Competência inválida." },
      { status: 400 }
    );
  }

  const result = await computeMonthlyBillingPreview({
    tenantId: ctx.tenantId,
    branchId: ctx.branchId,
    referenceMonth: parsed.data.referenceMonth,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }

  return NextResponse.json(result, { status: 200 });
}
