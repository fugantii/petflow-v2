import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { prisma } from "@/lib/prisma";
import {
  ALLOWED_UPLOAD_MIMES,
  MAX_UPLOAD_BYTES,
  validateDataUrlUpload,
} from "@/lib/upload-security";

export const dynamic = "force-dynamic";

const uploadProofSchema = z.object({
  proofDataUrl: z
    .string()
    .min(1, "Selecione um arquivo de comprovante.")
    .max(4_500_000, "O arquivo enviado excede o limite máximo de 3MB."),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.tenantId) {
    return NextResponse.json(
      { error: "Não autenticado." },
      { status: 401 }
    );
  }

  const canAccessTutorPortal =
    ctx.role === "TUTOR" ||
    ctx.isAlsoTutor ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!canAccessTutorPortal) {
    return NextResponse.json(
      { error: "Sem permissão para enviar comprovante." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = uploadProofSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Arquivo inválido." },
      { status: 400 }
    );
  }

  const validation = validateDataUrlUpload(parsed.data.proofDataUrl, {
    allowedMimes: ALLOWED_UPLOAD_MIMES,
    maxBytes: MAX_UPLOAD_BYTES,
    allowHttps: false,
  });
  if (!validation.ok || !validation.value) {
    return NextResponse.json(
      {
        error: validation.ok
          ? "Selecione um arquivo JPG, PNG, WEBP ou PDF."
          : validation.message,
      },
      { status: validation.ok ? 400 : validation.status }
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

  const tutorIds = Array.from(
    new Set([
      ...(directTutor ? [directTutor.id] : []),
      ...coTutorLinks.map((c) => c.tutorId),
    ])
  );

  if (tutorIds.length === 0) {
    return NextResponse.json(
      { error: "Perfil de tutor não encontrado." },
      { status: 403 }
    );
  }

  const entry = await prisma.ledgerEntry.findFirst({
    where: {
      id,
      tenantId: ctx.tenantId,
      tutorId: { in: tutorIds },
    },
    select: { id: true, status: true },
  });

  if (!entry) {
    return NextResponse.json(
      { error: "Cobrança não encontrada para este tutor." },
      { status: 404 }
    );
  }

  if (entry.status !== "OPEN") {
    return NextResponse.json(
      { error: "Esta cobrança não está mais em aberto." },
      { status: 400 }
    );
  }

  const uploadedAt = new Date();
  await prisma.ledgerEntry.update({
    where: { id: entry.id },
    data: {
      paymentProofUrl: validation.value,
      paymentProofUploadedAt: uploadedAt,
      paymentProofStatus: "PENDING_REVIEW",
    },
  });

  revalidatePath("/tutor");
  revalidatePath("/dashboard/financeiro");

  return NextResponse.json({
    ok: true,
    paymentProofStatus: "PENDING_REVIEW",
    paymentProofUploadedAt: uploadedAt.toISOString(),
    message: "Comprovante enviado! Aguardando conferência da equipe.",
  });
}
