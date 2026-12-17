import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { decryptCpf } from "@/lib/cpf-crypto";
import { formatCpf } from "@/lib/cpf-format";
import { canManageCadastral } from "@/lib/permissions";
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

  if (!canManageCadastral(ctx)) {
    return NextResponse.json(
      { error: "Apenas Administrativo, Gerente ou Administrador podem revelar CPF." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const coTutor = await prisma.coTutor.findFirst({
    where: {
      id,
      tenantId: ctx.tenantId,
      tutor: { branchId: ctx.branchId },
    },
    select: {
      id: true,
      cpfEncrypted: true,
      cpfMasked: true,
    },
  });

  if (!coTutor) {
    return NextResponse.json(
      { error: "Co-tutor não encontrado nesta filial." },
      { status: 404 }
    );
  }

  if (!coTutor.cpfEncrypted) {
    return NextResponse.json(
      { error: "Nenhum CPF criptografado cadastrado para este co-tutor." },
      { status: 404 }
    );
  }

  try {
    const digits = decryptCpf(coTutor.cpfEncrypted);
    console.info("[AUDIT_CPF_REVEAL]", {
      target: "CoTutor",
      coTutorId: coTutor.id,
      actorUserId: ctx.userId,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      at: new Date().toISOString(),
    });
    return NextResponse.json(
      {
        cpf: formatCpf(digits),
        cpfMasked: coTutor.cpfMasked,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("Erro ao descriptografar CPF de co-tutor:", err);
    return NextResponse.json(
      { error: "Não foi possível descriptografar o CPF." },
      { status: 500 }
    );
  }
}
