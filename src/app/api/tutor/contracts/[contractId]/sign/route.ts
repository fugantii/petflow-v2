import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ contractId: string }> }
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

  let body: { accepted?: boolean } = {};
  try {
    body = (await request.json()) as { accepted?: boolean };
  } catch {
    body = {};
  }

  if (body.accepted !== true) {
    return NextResponse.json(
      {
        error:
          "É obrigatório marcar que leu e concorda com os termos antes de assinar.",
      },
      { status: 400 }
    );
  }

  const [directTutor, coTutorLinks] = await Promise.all([
    prisma.tutor.findFirst({
      where: { tenantId: ctx.tenantId, userId: ctx.userId },
      select: { id: true },
    }),
    prisma.coTutor.findMany({
      where: { tenantId: ctx.tenantId, userId: ctx.userId },
      select: { tutorId: true },
    }),
  ]);

  const allowedTutorIds = Array.from(
    new Set([
      ...(directTutor ? [directTutor.id] : []),
      ...coTutorLinks.map((c) => c.tutorId),
    ])
  );

  if (allowedTutorIds.length === 0) {
    return NextResponse.json(
      { error: "Perfil de tutor não encontrado." },
      { status: 403 }
    );
  }

  const { contractId } = await context.params;

  const contract = await prisma.contract.findFirst({
    where: {
      id: contractId,
      tenantId: ctx.tenantId,
      tutorId: { in: allowedTutorIds },
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!contract) {
    return NextResponse.json(
      { error: "Contrato não encontrado para o seu perfil." },
      { status: 404 }
    );
  }

  if (contract.status !== "PENDING_SIGNATURE") {
    return NextResponse.json(
      { error: "Este contrato não está mais pendente de assinatura." },
      { status: 400 }
    );
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "IP não identificado";

  const signedAt = new Date();

  const updated = await prisma.contract.updateMany({
    where: {
      id: contract.id,
      tenantId: ctx.tenantId,
      tutorId: { in: allowedTutorIds },
      status: "PENDING_SIGNATURE",
    },
    data: {
      status: "SIGNED",
      signedAt,
      signedIp: clientIp,
    },
  });

  if (updated.count !== 1) {
    return NextResponse.json(
      { error: "Este contrato não está mais pendente de assinatura." },
      { status: 400 }
    );
  }

  revalidatePath("/tutor");
  revalidatePath("/dashboard/contratos");
  revalidatePath("/dashboard");

  return NextResponse.json(
    {
      ok: true,
      signedAt: signedAt.toISOString(),
      signedIp: clientIp,
      message: "Contrato assinado digitalmente com sucesso!",
    },
    { status: 200 }
  );
  } catch (err) {
    console.error("Erro ao assinar contrato:", err);
    return NextResponse.json(
      { error: "Erro interno ao registrar assinatura do contrato." },
      { status: 500 }
    );
  }
}
