import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
import { escapeHtml } from "@/lib/html-security";

export interface SendMailResult {
  sent: boolean;
  error?: string;
}

export interface MailProviderInfo {
  provider: "resend" | "gmail" | "none";
  label: string;
}

export interface PresentationEmailRecipientResult {
  email: string;
  sent: boolean;
  error?: string;
}

export interface SendPresentationMailResult extends SendMailResult {
  provider: "resend" | "gmail" | "none";
  results: PresentationEmailRecipientResult[];
}

export function getAppBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export function getMailProviderInfo(): MailProviderInfo {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.EMAIL_FROM?.trim();
  if (resendKey && emailFrom) {
    return {
      provider: "resend",
      label: `Domínio Autenticado (Resend • ${emailFrom})`,
    };
  }

  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();
  if (gmailUser && gmailPass) {
    return {
      provider: "gmail",
      label: `Gmail SMTP (${gmailUser})`,
    };
  }

  return {
    provider: "none",
    label: "Nenhum provedor de e-mail configurado",
  };
}

function createGmailTransporter() {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.trim();

  if (!user || !pass) {
    return null;
  }

  return {
    from: `"Igor Fuganti — PetFlow" <${user}>`,
    replyTo: process.env.EMAIL_REPLY_TO?.trim() || user,
    transporter: nodemailer.createTransport({
      service: "gmail",
      auth: {
        user,
        pass,
      },
    }),
  };
}

async function sendSingleEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; path: string }[];
}): Promise<SendMailResult> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = process.env.EMAIL_FROM?.trim();
  const entityRefId = crypto.randomUUID();

  if (resendKey && emailFrom) {
    try {
      const resendAttachments = (params.attachments ?? [])
        .filter((att) => fs.existsSync(att.path))
        .map((att) => ({
          filename: att.filename,
          content: fs.readFileSync(att.path).toString("base64"),
        }));

      const replyTo = process.env.EMAIL_REPLY_TO?.trim() || emailFrom;
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [params.to],
          reply_to: replyTo,
          subject: params.subject,
          html: params.html,
          text: params.text,
          headers: {
            "X-Entity-Ref-ID": entityRefId,
          },
          ...(resendAttachments.length > 0
            ? { attachments: resendAttachments }
            : {}),
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        console.error("Erro na API Resend:", response.status, errBody);
        return {
          sent: false,
          error: `Falha ao enviar via Resend (${response.status}).`,
        };
      }

      return { sent: true };
    } catch (err) {
      console.error("Erro ao conectar na API Resend:", err);
      return {
        sent: false,
        error: "Falha ao conectar no serviço de envio Resend.",
      };
    }
  }

  const setup = createGmailTransporter();
  if (!setup) {
    return {
      sent: false,
      error:
        "Serviço de envio de e-mail não configurado no servidor (RESEND_API_KEY/EMAIL_FROM ou GMAIL_USER/GMAIL_APP_PASSWORD).",
    };
  }

  try {
    await setup.transporter.sendMail({
      from: setup.from,
      replyTo: setup.replyTo,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
      headers: {
        "X-Entity-Ref-ID": entityRefId,
      },
      attachments: params.attachments,
    });
    return { sent: true };
  } catch (err) {
    console.error("Erro ao enviar e-mail via Gmail SMTP:", err);
    return {
      sent: false,
      error: "Falha ao conectar no serviço de envio de e-mail.",
    };
  }
}

function buildEmailLayout(params: {
  tenantName: string;
  title: string;
  bodyHtml: string;
}): string {
  const safeTenant = escapeHtml(params.tenantName);
  const safeTitle = escapeHtml(params.title);

  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:24px;background-color:#FAF6F0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#3E2723;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E6D9C8;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background-color:#7C4A21;padding:22px 28px;color:#FFFFFF;">
        <p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.88;">PetFlow</p>
        <h1 style="margin:6px 0 0 0;font-size:20px;font-weight:700;color:#FFFFFF;">${safeTenant}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h2 style="margin:0 0 16px 0;font-size:18px;font-weight:700;color:#3E2723;">${safeTitle}</h2>
        ${params.bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background-color:#FAF6F0;border-top:1px solid #EFE6DA;font-size:12px;color:#6D4C41;">
        Enviado com segurança pela plataforma PetFlow. Caso não tenha solicitado este e-mail, desconsidere esta mensagem.
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

export async function sendInitialPasswordEmail(params: {
  to: string;
  recipientName: string;
  tenantName: string;
  tenantSlug: string;
  tempPassword: string;
}): Promise<SendMailResult> {
  const loginUrl = `${getAppBaseUrl()}/login/${params.tenantSlug}`;
  const safeName = escapeHtml(params.recipientName);
  const safeEmail = escapeHtml(params.to);
  const safePwd = escapeHtml(params.tempPassword);
  const safeUrl = escapeHtml(loginUrl);

  const html = buildEmailLayout({
    tenantName: params.tenantName,
    title: "Seus dados de acesso ao PetFlow",
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#3E2723;">
        Olá, <strong>${safeName}</strong>! Uma nova senha inicial temporária foi gerada para o seu acesso em <strong>${escapeHtml(params.tenantName)}</strong>.
      </p>
      <div style="margin:18px 0;padding:16px;background-color:#FAF6F0;border:1px solid #E6D9C8;border-radius:12px;font-size:14px;line-height:1.7;">
        <div><strong>E-mail de login:</strong> ${safeEmail}</div>
        <div><strong>Senha temporária:</strong> <code style="background:#FFFFFF;padding:2px 8px;border-radius:6px;border:1px solid #DFD2C0;font-weight:700;color:#7C4A21;">${safePwd}</code></div>
      </div>
      <p style="margin:0 0 20px 0;font-size:13px;line-height:1.5;color:#6D4C41;">
        Recomendamos alterar sua senha após o primeiro acesso. Utilize o botão abaixo para entrar no portal da unidade:
      </p>
      <p style="margin:0 0 18px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#7C4A21;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">
          Acessar ${escapeHtml(params.tenantName)}
        </a>
      </p>
      <p style="margin:0;font-size:12px;color:#8D6E63;word-break:break-all;">
        Link direto: <a href="${safeUrl}" style="color:#7C4A21;">${safeUrl}</a>
      </p>
    `,
  });

  const text = [
    `Olá, ${params.recipientName}!`,
    `Seus dados de acesso para ${params.tenantName} (PetFlow):`,
    `Link de acesso: ${loginUrl}`,
    `E-mail: ${params.to}`,
    `Senha temporária: ${params.tempPassword}`,
    "",
    "Recomendamos alterar sua senha após o acesso.",
  ].join("\n");

  return sendSingleEmail({
    to: params.to,
    subject: `Acesso ao PetFlow — ${params.tenantName}`,
    text,
    html,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  recipientName: string;
  tenantName: string;
  resetUrl: string;
}): Promise<SendMailResult> {
  const safeName = escapeHtml(params.recipientName);
  const safeUrl = escapeHtml(params.resetUrl);

  const html = buildEmailLayout({
    tenantName: params.tenantName,
    title: "Redefinição de senha",
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#3E2723;">
        Olá, <strong>${safeName}</strong>! O administrador da unidade <strong>${escapeHtml(params.tenantName)}</strong> enviou um link para você cadastrar uma nova senha no PetFlow.
      </p>
      <p style="margin:0 0 20px 0;font-size:13px;line-height:1.5;color:#6D4C41;">
        Este link é pessoal e válido por <strong>24 horas</strong>.
      </p>
      <p style="margin:0 0 20px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#7C4A21;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">
          Criar Nova Senha
        </a>
      </p>
      <p style="margin:0;font-size:12px;color:#8D6E63;word-break:break-all;">
        Se o botão não abrir, copie e cole este link no navegador:<br />
        <a href="${safeUrl}" style="color:#7C4A21;">${safeUrl}</a>
      </p>
    `,
  });

  const text = [
    `Olá, ${params.recipientName}!`,
    `Use o link abaixo (válido por 24 horas) para redefinir sua senha em ${params.tenantName} (PetFlow):`,
    params.resetUrl,
  ].join("\n");

  return sendSingleEmail({
    to: params.to,
    subject: `Troca de Senha — ${params.tenantName} (PetFlow)`,
    text,
    html,
  });
}

export async function sendAdaptationApprovedEmail(params: {
  to: string;
  recipientName: string;
  tenantName: string;
  dogName: string;
  tenantSlug: string;
}): Promise<SendMailResult> {
  const portalUrl = `${getAppBaseUrl()}/login/${params.tenantSlug}`;
  const safeName = escapeHtml(params.recipientName);
  const safeDog = escapeHtml(params.dogName);
  const safeUrl = escapeHtml(portalUrl);

  const html = buildEmailLayout({
    tenantName: params.tenantName,
    title: `Adaptação de ${params.dogName} aprovada!`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#3E2723;">
        Olá, <strong>${safeName}</strong>! O relatório comportamental de adaptação de <strong>${safeDog}</strong> foi aprovado pela nossa equipe em <strong>${escapeHtml(params.tenantName)}</strong>.
      </p>
      <p style="margin:0 0 20px 0;font-size:13px;line-height:1.5;color:#6D4C41;">
        Acesse o Portal do Tutor para conferir o parecer completo da adaptação e acompanhar os próximos passos da matrícula.
      </p>
      <p style="margin:0 0 16px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#7C4A21;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">
          Acessar Portal do Tutor
        </a>
      </p>
    `,
  });

  const text = [
    `Olá, ${params.recipientName}!`,
    `A adaptação de ${params.dogName} em ${params.tenantName} foi aprovada e o relatório já está disponível no Portal do Tutor.`,
    `Acesse: ${portalUrl}`,
  ].join("\n");

  return sendSingleEmail({
    to: params.to,
    subject: `Relatório de Adaptação Liberado (${params.dogName}) — ${params.tenantName}`,
    text,
    html,
  });
}

export async function sendPendingContractEmail(params: {
  to: string;
  recipientName: string;
  tenantName: string;
  tenantSlug: string;
  contractTitle: string;
  isAddendum?: boolean;
  contractType?: "INITIAL" | "ADDENDUM" | "HOTEL";
  monthlyAmountLabel: string;
}): Promise<SendMailResult> {
  const portalUrl = `${getAppBaseUrl()}/login/${params.tenantSlug}`;
  const safeName = escapeHtml(params.recipientName);
  const safeTitle = escapeHtml(params.contractTitle);
  const safeAmount = escapeHtml(params.monthlyAmountLabel);
  const safeUrl = escapeHtml(portalUrl);
  const resolvedType =
    params.contractType ?? (params.isAddendum ? "ADDENDUM" : "INITIAL");
  const docLabel =
    resolvedType === "HOTEL"
      ? "Contrato de Hospedagem (Hotel)"
      : resolvedType === "ADDENDUM"
        ? "Aditivo Contratual"
        : "Contrato";
  const amountLabelPrefix =
    resolvedType === "HOTEL"
      ? "Valor total estimado da hospedagem:"
      : "Valor mensal consolidado:";

  const html = buildEmailLayout({
    tenantName: params.tenantName,
    title: `${docLabel} aguardando sua assinatura digital`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#3E2723;">
        Olá, <strong>${safeName}</strong>! Um novo documento foi disponibilizado pela unidade <strong>${escapeHtml(params.tenantName)}</strong> para a sua leitura e assinatura digital no Portal do Tutor.
      </p>
      <div style="margin:16px 0;padding:14px;background-color:#FAF6F0;border:1px solid #E6D9C8;border-radius:12px;font-size:13px;line-height:1.7;">
        <div><strong>Documento:</strong> ${safeTitle}</div>
        <div><strong>${amountLabelPrefix}</strong> ${safeAmount}</div>
      </div>
      <p style="margin:0 0 18px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#7C4A21;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">
          Ler e Assinar no Portal do Tutor
        </a>
      </p>
    `,
  });

  const text = [
    `Olá, ${params.recipientName}!`,
    `Há um ${docLabel} aguardando sua assinatura digital em ${params.tenantName}:`,
    `${params.contractTitle} (${params.monthlyAmountLabel})`,
    `Acesse o Portal do Tutor: ${portalUrl}`,
  ].join("\n");

  return sendSingleEmail({
    to: params.to,
    subject: `${docLabel} para Assinatura Digital — ${params.tenantName}`,
    text,
    html,
  });
}

export async function sendPresentationEmail(params: {
  to: string[];
  subject: string;
  html: string;
  text: string;
  attachSpreadsheet: boolean;
}): Promise<SendPresentationMailResult> {
  const providerInfo = getMailProviderInfo();
  if (providerInfo.provider === "none") {
    return {
      sent: false,
      provider: "none",
      results: [],
      error:
        "Serviço de envio de e-mail não configurado no servidor (RESEND_API_KEY/EMAIL_FROM ou GMAIL_USER/GMAIL_APP_PASSWORD).",
    };
  }

  const attachments: { filename: string; path: string }[] = [];
  if (params.attachSpreadsheet) {
    const xlsxPath = path.resolve(
      process.cwd(),
      "public/downloads/acessos-happydog-homolog.xlsx"
    );
    if (fs.existsSync(xlsxPath)) {
      attachments.push({
        filename: "acessos-happydog-homolog.xlsx",
        path: xlsxPath,
      });
    }
  }

  const uniqueRecipients = Array.from(
    new Set(params.to.map((e) => e.trim()).filter(Boolean))
  );
  const results: PresentationEmailRecipientResult[] = [];

  for (const recipient of uniqueRecipients) {
    const res = await sendSingleEmail({
      to: recipient,
      subject: params.subject,
      text: params.text,
      html: params.html,
      attachments,
    });
    results.push({
      email: recipient,
      sent: res.sent,
      ...(res.error ? { error: res.error } : {}),
    });
  }

  const anySent = results.some((r) => r.sent);
  const failed = results.filter((r) => !r.sent);

  return {
    sent: anySent,
    provider: providerInfo.provider,
    results,
    ...(failed.length > 0
      ? {
          error:
            failed.length === results.length
              ? failed[0]?.error ?? "Falha ao enviar e-mails."
              : `Falha ao enviar para: ${failed.map((f) => f.email).join(", ")}`,
        }
      : {}),
  };
}

export async function sendSaasInvoiceEmail(params: {
  to: string;
  recipientName: string;
  tenantName: string;
  referenceMonth: string;
  description: string;
  amountLabel: string;
  dueDateLabel: string;
  pixCode?: string | null;
}): Promise<SendMailResult> {
  const settingsUrl = `${getAppBaseUrl()}/dashboard/configuracoes`;
  const safeName = escapeHtml(params.recipientName);
  const safeTenant = escapeHtml(params.tenantName);
  const safeDesc = escapeHtml(params.description);
  const safeAmount = escapeHtml(params.amountLabel);
  const safeDue = escapeHtml(params.dueDateLabel);
  const safePix = params.pixCode ? escapeHtml(params.pixCode) : null;
  const safeUrl = escapeHtml(settingsUrl);

  const html = buildEmailLayout({
    tenantName: "PetFlow SaaS",
    title: `Fatura ${params.referenceMonth} — ${params.tenantName}`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#3E2723;">
        Olá, <strong>${safeName}</strong>! A fatura da assinatura PetFlow da unidade <strong>${safeTenant}</strong> está disponível.
      </p>
      <div style="margin:16px 0;padding:14px;background-color:#FAF6F0;border:1px solid #E6D9C8;border-radius:12px;font-size:13px;line-height:1.7;">
        <div><strong>Descrição:</strong> ${safeDesc}</div>
        <div><strong>Referência:</strong> ${escapeHtml(params.referenceMonth)}</div>
        <div><strong>Vencimento:</strong> ${safeDue}</div>
        <div><strong>Valor:</strong> ${safeAmount}</div>
      </div>
      ${
        safePix
          ? `<div style="margin:16px 0;padding:12px;background-color:#FAF6F0;border:1px dashed #7C4A21;border-radius:10px;font-size:12px;word-break:break-all;">
              <strong>Pix Copia e Cola:</strong><br />
              <code>${safePix}</code>
            </div>`
          : ""
      }
      <p style="margin:0 0 18px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#7C4A21;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">
          Acessar Minha Assinatura
        </a>
      </p>
    `,
  });

  const text = [
    `Olá, ${params.recipientName}!`,
    `Fatura PetFlow SaaS (${params.tenantName}) — ${params.referenceMonth}`,
    `Descrição: ${params.description}`,
    `Vencimento: ${params.dueDateLabel}`,
    `Valor: ${params.amountLabel}`,
    ...(params.pixCode ? ["", `Pix Copia e Cola: ${params.pixCode}`] : []),
    "",
    `Acesse Minha Assinatura: ${settingsUrl}`,
  ].join("\n");

  return sendSingleEmail({
    to: params.to,
    subject: `Fatura PetFlow ${params.referenceMonth} — ${params.tenantName}`,
    text,
    html,
  });
}

export async function sendCoTutorWelcomeEmail(params: {
  to: string;
  recipientName: string;
  tenantName: string;
  tenantSlug: string;
  tempPassword: string;
  primaryTutorName: string;
}): Promise<SendMailResult> {
  const loginUrl = `${getAppBaseUrl()}/login/${params.tenantSlug}`;
  const safeName = escapeHtml(params.recipientName);
  const safePrimary = escapeHtml(params.primaryTutorName);
  const safeEmail = escapeHtml(params.to);
  const safePwd = escapeHtml(params.tempPassword);
  const safeUrl = escapeHtml(loginUrl);

  const html = buildEmailLayout({
    tenantName: params.tenantName,
    title: "Seu acesso de Co-tutor foi aprovado!",
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#3E2723;">
        Olá, <strong>${safeName}</strong>! Seu cadastro como co-tutor(a) vinculado(a) a <strong>${safePrimary}</strong> foi aprovado pela equipe de <strong>${escapeHtml(params.tenantName)}</strong>.
      </p>
      <div style="margin:18px 0;padding:16px;background-color:#FAF6F0;border:1px solid #E6D9C8;border-radius:12px;font-size:14px;line-height:1.7;">
        <div><strong>E-mail de login:</strong> ${safeEmail}</div>
        <div><strong>Senha temporária:</strong> <code style="background:#FFFFFF;padding:2px 8px;border-radius:6px;border:1px solid #DFD2C0;font-weight:700;color:#7C4A21;">${safePwd}</code></div>
      </div>
      <p style="margin:0 0 20px 0;font-size:13px;line-height:1.5;color:#6D4C41;">
        No primeiro acesso, recomendamos alterar sua senha no Portal do Tutor.
      </p>
      <p style="margin:0 0 18px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#7C4A21;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">
          Acessar Portal do Tutor
        </a>
      </p>
    `,
  });

  const text = [
    `Olá, ${params.recipientName}!`,
    `Seu acesso como co-tutor(a) em ${params.tenantName} foi aprovado.`,
    `E-mail: ${params.to}`,
    `Senha temporária: ${params.tempPassword}`,
    `Acesse: ${loginUrl}`,
  ].join("\n");

  return sendSingleEmail({
    to: params.to,
    subject: `Acesso de Co-tutor aprovado — ${params.tenantName}`,
    text,
    html,
  });
}

export async function sendCommercialDocumentEmail(params: {
  to: string;
  recipientName: string;
  recipientCompanyName: string;
  docType: "PROPOSAL" | "SAAS_CONTRACT" | string;
  title: string;
  monthlyFeeLabel: string;
  expiresAtLabel?: string | null;
  publicUrl: string;
}): Promise<SendMailResult> {
  const isContract = params.docType === "SAAS_CONTRACT";
  const docLabel = isContract
    ? "Contrato SaaS & Anexo LGPD (DPA)"
    : "Proposta Comercial";
  const safeName = escapeHtml(params.recipientName);
  const safeCompany = escapeHtml(params.recipientCompanyName);
  const safeTitle = escapeHtml(params.title);
  const safeAmount = escapeHtml(params.monthlyFeeLabel);
  const safeUrl = escapeHtml(params.publicUrl);

  const html = buildEmailLayout({
    tenantName: "PetFlow Comercial",
    title: `${docLabel} disponível para leitura e aceite`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#3E2723;">
        Olá, <strong>${safeName}</strong>! Preparamos o documento abaixo para <strong>${safeCompany}</strong>:
      </p>
      <div style="margin:16px 0;padding:14px;background-color:#FAF6F0;border:1px solid #E6D9C8;border-radius:12px;font-size:13px;line-height:1.7;">
        <div><strong>Documento:</strong> ${safeTitle}</div>
        <div><strong>Mensalidade:</strong> ${safeAmount}</div>
        ${
          params.expiresAtLabel
            ? `<div><strong>Validade:</strong> ${escapeHtml(params.expiresAtLabel)}</div>`
            : ""
        }
      </div>
      <p style="margin:0 0 18px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#7C4A21;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">
          Visualizar e Confirmar Aceite
        </a>
      </p>
      <p style="margin:0;font-size:12px;color:#8D6E63;word-break:break-all;">
        Link direto: <a href="${safeUrl}" style="color:#7C4A21;">${safeUrl}</a>
      </p>
    `,
  });

  const text = [
    `Olá, ${params.recipientName}!`,
    `${docLabel} para ${params.recipientCompanyName}: ${params.title}`,
    `Mensalidade: ${params.monthlyFeeLabel}`,
    `Acesse o link para leitura e aceite eletrônico: ${params.publicUrl}`,
  ].join("\n");

  return sendSingleEmail({
    to: params.to,
    subject: `${docLabel} — ${params.recipientCompanyName} (PetFlow)`,
    text,
    html,
  });
}

export async function sendCommercialAcceptanceConfirmationEmail(params: {
  to: string[];
  recipientCompanyName: string;
  docType: "PROPOSAL" | "SAAS_CONTRACT" | string;
  title: string;
  acceptedAtLabel: string;
  acceptedByName: string;
  acceptedByDocumentMasked: string;
  verificationCode: string;
}): Promise<void> {
  const isContract = params.docType === "SAAS_CONTRACT";
  const docLabel = isContract
    ? "Contrato SaaS & Anexo LGPD (DPA)"
    : "Proposta Comercial";

  const html = buildEmailLayout({
    tenantName: "PetFlow Comercial",
    title: `Comprovante de Aceite Eletrônico — ${docLabel}`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#3E2723;">
        Confirmamos o registro de aceite eletrônico do documento abaixo para <strong>${escapeHtml(params.recipientCompanyName)}</strong>.
      </p>
      <div style="margin:16px 0;padding:14px;background-color:#FAF6F0;border:1px solid #E6D9C8;border-radius:12px;font-size:13px;line-height:1.7;">
        <div><strong>Documento:</strong> ${escapeHtml(params.title)}</div>
        <div><strong>Responsável pelo aceite:</strong> ${escapeHtml(params.acceptedByName)} (${escapeHtml(params.acceptedByDocumentMasked)})</div>
        <div><strong>Data/Hora:</strong> ${escapeHtml(params.acceptedAtLabel)}</div>
        <div><strong>Código de Verificação:</strong> <code>${escapeHtml(params.verificationCode)}</code></div>
      </div>
    `,
  });

  const text = [
    `Comprovante de Aceite Eletrônico — ${docLabel}`,
    `Empresa: ${params.recipientCompanyName}`,
    `Documento: ${params.title}`,
    `Responsável: ${params.acceptedByName} (${params.acceptedByDocumentMasked})`,
    `Data/Hora: ${params.acceptedAtLabel}`,
    `Código de Verificação: ${params.verificationCode}`,
  ].join("\n");

  const uniqueEmails = Array.from(
    new Set(params.to.map((e) => e.trim()).filter(Boolean))
  );

  for (const email of uniqueEmails) {
    await sendSingleEmail({
      to: email,
      subject: `Aceite Confirmado: ${params.title} — ${params.recipientCompanyName}`,
      text,
      html,
    }).catch((err) => {
      console.error("Erro ao enviar confirmação de aceite comercial:", err);
    });
  }
}
