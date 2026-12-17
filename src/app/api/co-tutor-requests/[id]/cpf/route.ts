import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { decryptCpf } from "@/lib/cpf-crypto";
import { formatCpf } from "@/lib/cpf-format";
import { canManageOperationsAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.tenantId || !ctx.branchId) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (!canManageOperationsAdmin(ctx)) {
    return NextResponse.json(
      { error: "Apenas Administrativo, Gerente ou Administrador podem revelar CPF." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const reqRow = await prisma.coTutorRequest.findFirst({
    where: {
      id,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
    },
    select: {
      id: true,
      cpfEncrypted: true,
      cpfMasked: true,
    },
  });

  if (!reqRow) {
    return NextResponse.json(
      { error: "Solicitação não encontrada." },
      { status: 404 }
    );
  }

  if (!reqRow.cpfEncrypted) {
    return NextResponse.json(
      { error: "Nenhum CPF disponível nesta solicitação." },
      { status: 404 }
    );
  }

  try {
    const digits = decryptCpf(reqRow.cpfEncrypted);
    console.info("[AUDIT_CPF_REVEAL]", {
      target: "CoTutorRequest",
      requestId: reqRow.id,
      actorUserId: ctx.userId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      at: new Date().toISOString(),
    });
    return NextResponse.json(
      {
        cpf: formatCpf(digits),
        cpfMasked: reqRow.cpfMasked,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("Erro ao descriptografar CPF da solicitação:", err);
    return NextResponse.json(
      { error: "Não foi possível descriptografar o CPF." },
      { status: 500 }
    );
  }
}
