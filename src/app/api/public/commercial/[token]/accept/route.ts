import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { encryptSensitiveDocument } from "@/lib/cpf-crypto";
import {
  isValidCpfOrCnpj,
  maskDocumentLgpd,
  normalizeDocumentDigits,
} from "@/lib/cpf-format";
import { sendCommercialAcceptanceConfirmationEmail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

const acceptSchema = z.object({
  acceptedByName: z
    .string()
    .trim()
    .min(3, "Informe o nome completo do responsável legal.")
    .max(140),
  acceptedByRole: z
    .string()
    .trim()
    .min(2, "Informe o cargo ou função.")
    .max(100),
  acceptedByEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um e-mail válido."),
  documentNumber: z.string().trim().min(11, "Informe um CPF ou CNPJ válido."),
  acceptedTerms: z.literal(true, {
    message: "É obrigatório confirmar a leitura e concordância com o documento.",
  }),
  acceptedDpa: z.boolean().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const limit = checkRateLimit({
      key: `public:commercial-accept:${ip}`,
      limit: 15,
      windowMs: 60_000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Muitas tentativas em sequência. Aguarde 1 minuto." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const { token } = await context.params;
    const cleanToken = token?.trim() ?? "";
    if (!cleanToken) {
      return NextResponse.json(
        { error: "Link inválido." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(cleanToken, "utf8")
      .digest("hex");

    const body = await request.json().catch(() => ({}));
    const parsed = acceptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const docDigits = normalizeDocumentDigits(parsed.data.documentNumber);
    if (!isValidCpfOrCnpj(docDigits)) {
      return NextResponse.json(
        { error: "CPF ou CNPJ inválido. Verifique os dígitos informados." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const doc = await prisma.saasCommercialDocument.findUnique({
      where: { publicTokenHash: tokenHash },
      select: {
        id: true,
        type: true,
        status: true,
        title: true,
        recipientCompanyName: true,
        contentSha256: true,
        expiresAt: true,
      },
    });

    if (!doc) {
      return NextResponse.json(
        { error: "Documento não encontrado ou link expirado." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (doc.type === "SAAS_CONTRACT" && parsed.data.acceptedDpa !== true) {
      return NextResponse.json(
        {
          error:
            "É obrigatório confirmar ciência do Anexo I — Acordo de Tratamento de Dados (LGPD/DPA).",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const now = new Date();
    if (doc.expiresAt && doc.expiresAt < now) {
      await prisma.saasCommercialDocument.updateMany({
        where: { id: doc.id, status: { in: ["SENT", "VIEWED"] } },
        data: { status: "EXPIRED" },
      });
      return NextResponse.json(
        { error: "O prazo de validade deste documento expirou." },
        { status: 410, headers: NO_STORE_HEADERS }
      );
    }

    if (doc.status !== "SENT" && doc.status !== "VIEWED") {
      return NextResponse.json(
        {
          error:
            doc.status === "ACCEPTED"
              ? "Este documento já foi aceito anteriormente."
              : "Este documento não está mais disponível para aceite.",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const docMasked = maskDocumentLgpd(docDigits);
    const docEncrypted = encryptSensitiveDocument(docDigits);
    const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;

    // Trava atômica para impedir duplo aceite
    const lock = await prisma.saasCommercialDocument.updateMany({
      where: {
        id: doc.id,
        publicTokenHash: tokenHash,
        status: { in: ["SENT", "VIEWED"] },
      },
      data: {
        status: "ACCEPTED",
        acceptedAt: now,
        acceptedByName: parsed.data.acceptedByName,
        acceptedByRole: parsed.data.acceptedByRole,
        acceptedByEmail: parsed.data.acceptedByEmail,
        acceptedByDocumentMasked: docMasked,
        acceptedByDocumentEncrypted: docEncrypted,
        acceptedIp: ip,
        acceptedUserAgent: userAgent,
      },
    });

    if (lock.count !== 1) {
      return NextResponse.json(
        { error: "Este documento já foi aceito ou cancelado." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const verificationCode = doc.contentSha256.slice(0, 16).toUpperCase();
    const acceptedAtLabel = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(now);

    const settings = await prisma.platformBillingSettings.findUnique({
      where: { id: "default" },
      select: { billingEmail: true, dpoEmail: true },
    });

    const notifyList = [
      parsed.data.acceptedByEmail,
      settings?.billingEmail ?? "",
      settings?.dpoEmail ?? "",
    ].filter(Boolean);

    void sendCommercialAcceptanceConfirmationEmail({
      to: notifyList,
      recipientCompanyName: doc.recipientCompanyName,
      docType: doc.type,
      title: doc.title,
      acceptedAtLabel,
      acceptedByName: parsed.data.acceptedByName,
      acceptedByDocumentMasked: docMasked,
      verificationCode,
    });

    return NextResponse.json(
      {
        ok: true,
        acceptedAt: now.toISOString(),
        acceptedByName: parsed.data.acceptedByName,
        acceptedByRole: parsed.data.acceptedByRole,
        acceptedByDocumentMasked: docMasked,
        verificationCode,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Erro ao registrar aceite comercial:", err);
    return NextResponse.json(
      { error: "Erro interno ao confirmar o aceite eletrônico." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
