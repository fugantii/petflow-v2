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
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const isAllowed =
    ctx.role === "TENANT_ADMIN" ||
    (ctx.isSuperAdmin && ctx.isSupportMode);

  if (!isAllowed) {
    return NextResponse.json(
      { error: "Apenas o Administrador da creche pode enviar comprovantes da assinatura." },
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

  const invoice = await prisma.saasInvoice.findFirst({
    where: { id, tenantId: ctx.tenantId },
    select: { id: true, status: true },
  });

  if (!invoice) {
    return NextResponse.json(
      { error: "Fatura não encontrada." },
      { status: 404 }
    );
  }

  if (invoice.status === "PAID" || invoice.status === "CANCELLED") {
    return NextResponse.json(
      { error: "Esta fatura já foi encerrada." },
      { status: 400 }
    );
  }

  await prisma.saasInvoice.update({
    where: { id: invoice.id },
    data: {
      paymentProofUrl: validation.value,
      paymentProofUploadedAt: new Date(),
      paymentProofStatus: "PENDING_REVIEW",
    },
  });

  revalidatePath("/dashboard/configuracoes");

  return NextResponse.json({
    ok: true,
    message: "Comprovante enviado para conferência da equipe PetFlow.",
  });
}
