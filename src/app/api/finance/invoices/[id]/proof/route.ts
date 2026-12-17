import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { canManageFinancialAndHR } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.tenantId || !ctx.branchId) {
    return NextResponse.json(
      { error: "Sessão ou filial ativa não encontrada." },
      { status: 401 }
    );
  }

  if (!canManageFinancialAndHR(ctx)) {
    return NextResponse.json(
      { error: "Sem permissão para visualizar comprovantes." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const entry = await prisma.ledgerEntry.findFirst({
    where: {
      id,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    select: {
      id: true,
      description: true,
      amount: true,
      paymentProofUrl: true,
      paymentProofUploadedAt: true,
      paymentProofStatus: true,
      tutor: { select: { name: true } },
    },
  });

  if (!entry || !entry.paymentProofUrl) {
    return NextResponse.json(
      { error: "Comprovante não encontrado para este lançamento." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      id: entry.id,
      tutorName: entry.tutor.name,
      description: entry.description,
      amount: Number(entry.amount),
      paymentProofUrl: entry.paymentProofUrl,
      paymentProofUploadedAt: entry.paymentProofUploadedAt
        ? entry.paymentProofUploadedAt.toISOString()
        : null,
      paymentProofStatus: entry.paymentProofStatus ?? "NONE",
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
