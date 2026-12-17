import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { getAppBaseUrl, sendCommercialDocumentEmail } from "@/lib/mailer";
import { formatCurrencyBRL } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    sendEmail?: boolean;
  };
  const shouldSendEmail = body.sendEmail !== false;

  const doc = await prisma.saasCommercialDocument.findUnique({
    where: { id },
    select: {
      id: true,
      type: true,
      status: true,
      title: true,
      recipientCompanyName: true,
      recipientContactName: true,
      recipientEmail: true,
      monthlyFee: true,
      expiresAt: true,
    },
  });

  if (!doc) {
    return NextResponse.json(
      { error: "Documento não encontrado." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (doc.status === "ACCEPTED" || doc.status === "CANCELLED") {
    return NextResponse.json(
      { error: "Este documento já foi finalizado e não pode gerar novo link." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto
    .createHash("sha256")
    .update(rawToken, "utf8")
    .digest("hex");

  const routePrefix =
    doc.type === "SAAS_CONTRACT" ? "/contrato-saas" : "/proposta";
  const publicUrl = `${getAppBaseUrl()}${routePrefix}/${rawToken}`;

  await prisma.saasCommercialDocument.update({
    where: { id: doc.id },
    data: {
      publicTokenHash: tokenHash,
      status: "SENT",
      sentAt: new Date(),
    },
  });

  let emailSent = false;
  let emailError: string | undefined;

  if (shouldSendEmail) {
    const expiresLabel = doc.expiresAt
      ? new Intl.DateTimeFormat("pt-BR", {
          timeZone: "America/Sao_Paulo",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }).format(doc.expiresAt)
      : null;

    const mailRes = await sendCommercialDocumentEmail({
      to: doc.recipientEmail,
      recipientName: doc.recipientContactName,
      recipientCompanyName: doc.recipientCompanyName,
      docType: doc.type,
      title: doc.title,
      monthlyFeeLabel: `${formatCurrencyBRL(doc.monthlyFee)}/mês`,
      expiresAtLabel: expiresLabel,
      publicUrl,
    });
    emailSent = mailRes.sent;
    emailError = mailRes.error;
  }

  return NextResponse.json(
    {
      ok: true,
      publicUrl,
      emailSent,
      emailError,
      message: emailSent
        ? "Link gerado e enviado por e-mail com sucesso."
        : "Link público gerado! Copie o link abaixo para enviar ao cliente.",
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
