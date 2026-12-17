import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (!ctx.isSuperAdmin && ctx.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const invoice = await prisma.saasInvoice.findUnique({
    where: { id },
    select: {
      id: true,
      paymentProofUrl: true,
      paymentProofUploadedAt: true,
      paymentProofStatus: true,
    },
  });

  if (!invoice || !invoice.paymentProofUrl) {
    return NextResponse.json(
      { error: "Comprovante não encontrado." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      id: invoice.id,
      paymentProofUrl: invoice.paymentProofUrl,
      paymentProofUploadedAt: invoice.paymentProofUploadedAt?.toISOString() ?? null,
      paymentProofStatus: invoice.paymentProofStatus,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
