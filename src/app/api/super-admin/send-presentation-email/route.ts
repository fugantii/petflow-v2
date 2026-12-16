import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { sendPresentationEmail } from "@/lib/mailer";

const sendPresentationSchema = z.object({
  recipients: z
    .string()
    .trim()
    .min(3, "Informe ao menos um e-mail destinatário."),
  subject: z.string().trim().min(3, "Informe o assunto do e-mail.").max(200),
  htmlBody: z.string().trim().min(10, "O corpo HTML não pode estar vazio."),
  textBody: z.string().trim().min(10, "O texto do e-mail não pode estar vazio."),
  attachSpreadsheet: z.boolean().default(true),
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = sendPresentationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const emails = parsed.data.recipients
    .split(/[,\n;]+/)
    .map((e) => e.trim())
    .filter(Boolean);

  if (emails.length === 0) {
    return NextResponse.json(
      { error: "Informe pelo menos um e-mail destinatário válido." },
      { status: 400 }
    );
  }

  const invalid = emails.find((e) => !EMAIL_REGEX.test(e));
  if (invalid) {
    return NextResponse.json(
      { error: `E-mail inválido: ${invalid}` },
      { status: 400 }
    );
  }

  const result = await sendPresentationEmail({
    to: emails,
    subject: parsed.data.subject,
    html: parsed.data.htmlBody,
    text: parsed.data.textBody,
    attachSpreadsheet: parsed.data.attachSpreadsheet,
  });

  if (!result.sent) {
    return NextResponse.json(
      {
        error: result.error ?? "Não foi possível enviar o e-mail.",
        results: result.results,
        provider: result.provider,
      },
      { status: 500 }
    );
  }

  const sentCount = result.results.filter((r) => r.sent).length;
  const failedEmails = result.results.filter((r) => !r.sent).map((r) => r.email);

  return NextResponse.json({
    ok: true,
    provider: result.provider,
    results: result.results,
    message:
      failedEmails.length > 0
        ? `Enviado individualmente para ${sentCount} de ${result.results.length} destinatário(s). Falha em: ${failedEmails.join(", ")}.`
        : `E-mail de apresentação enviado individualmente com sucesso para ${result.results.map((r) => r.email).join(", ")}.`,
  });
}
