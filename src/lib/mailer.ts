import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
import { escapeHtml } from "@/lib/html-security";

export interface SendMailResult {
  sent: boolean;
  error?: string;
}

export function getAppBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

function createGmailTransporter() {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.trim();

  if (!user || !pass) {
    return null;
  }

  return {
    from: `PetFlow <${user}>`,
    transporter: nodemailer.createTransport({
      service: "gmail",
      auth: {
        user,
        pass,
      },
    }),
  };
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
  const setup = createGmailTransporter();
  if (!setup) {
    return {
      sent: false,
      error: "Serviço de envio de e-mail não configurado no servidor.",
    };
  }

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

  try {
    await setup.transporter.sendMail({
      from: setup.from,
      to: params.to,
      subject: `Acesso ao PetFlow — ${params.tenantName}`,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error("Erro ao enviar e-mail de senha inicial:", err);
    return {
      sent: false,
      error: "Falha ao conectar no serviço de envio de e-mail.",
    };
  }
}

export async function sendPasswordResetEmail(params: {
  to: string;
  recipientName: string;
  tenantName: string;
  resetUrl: string;
}): Promise<SendMailResult> {
  const setup = createGmailTransporter();
  if (!setup) {
    return {
      sent: false,
      error: "Serviço de envio de e-mail não configurado no servidor.",
    };
  }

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

  try {
    await setup.transporter.sendMail({
      from: setup.from,
      to: params.to,
      subject: `Troca de Senha — ${params.tenantName} (PetFlow)`,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error("Erro ao enviar e-mail de troca de senha:", err);
    return {
      sent: false,
      error: "Falha ao conectar no serviço de envio de e-mail.",
    };
  }
}

export async function sendAdaptationApprovedEmail(params: {
  to: string;
  recipientName: string;
  tenantName: string;
  dogName: string;
  tenantSlug: string;
}): Promise<SendMailResult> {
  const setup = createGmailTransporter();
  if (!setup) {
    return {
      sent: false,
      error: "Serviço de envio de e-mail não configurado no servidor.",
    };
  }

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

  try {
    await setup.transporter.sendMail({
      from: setup.from,
      to: params.to,
      subject: `Relatório de Adaptação Liberado (${params.dogName}) — ${params.tenantName}`,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error("Erro ao enviar e-mail de adaptação aprovada:", err);
    return {
      sent: false,
      error: "Falha ao conectar no serviço de envio de e-mail.",
    };
  }
}

export async function sendPendingContractEmail(params: {
  to: string;
  recipientName: string;
  tenantName: string;
  tenantSlug: string;
  contractTitle: string;
  isAddendum: boolean;
  monthlyAmountLabel: string;
}): Promise<SendMailResult> {
  const setup = createGmailTransporter();
  if (!setup) {
    return {
      sent: false,
      error: "Serviço de envio de e-mail não configurado no servidor.",
    };
  }

  const portalUrl = `${getAppBaseUrl()}/login/${params.tenantSlug}`;
  const safeName = escapeHtml(params.recipientName);
  const safeTitle = escapeHtml(params.contractTitle);
  const safeAmount = escapeHtml(params.monthlyAmountLabel);
  const safeUrl = escapeHtml(portalUrl);
  const docLabel = params.isAddendum ? "Aditivo Contratual" : "Contrato";

  const html = buildEmailLayout({
    tenantName: params.tenantName,
    title: `${docLabel} aguardando sua assinatura digital`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#3E2723;">
        Olá, <strong>${safeName}</strong>! Um novo documento foi disponibilizado pela unidade <strong>${escapeHtml(params.tenantName)}</strong> para a sua leitura e assinatura digital no Portal do Tutor.
      </p>
      <div style="margin:16px 0;padding:14px;background-color:#FAF6F0;border:1px solid #E6D9C8;border-radius:12px;font-size:13px;line-height:1.7;">
        <div><strong>Documento:</strong> ${safeTitle}</div>
        <div><strong>Valor mensal consolidado:</strong> ${safeAmount}</div>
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

  try {
    await setup.transporter.sendMail({
      from: setup.from,
      to: params.to,
      subject: `${docLabel} para Assinatura Digital — ${params.tenantName}`,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error("Erro ao enviar e-mail de contrato pendente:", err);
    return {
      sent: false,
      error: "Falha ao conectar no serviço de envio de e-mail.",
    };
  }
}

export async function sendPresentationEmail(params: {
  to: string[];
  subject: string;
  html: string;
  text: string;
  attachSpreadsheet: boolean;
}): Promise<SendMailResult> {
  const setup = createGmailTransporter();
  if (!setup) {
    return {
      sent: false,
      error: "Serviço de envio de e-mail não configurado no servidor (GMAIL_USER / GMAIL_APP_PASSWORD).",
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

  try {
    await setup.transporter.sendMail({
      from: setup.from,
      to: params.to.join(", "),
      subject: params.subject,
      text: params.text,
      html: params.html,
      attachments,
    });
    return { sent: true };
  } catch (err) {
    console.error("Erro ao enviar e-mail de apresentação:", err);
    return {
      sent: false,
      error: "Falha ao conectar no serviço de envio de e-mail.",
    };
  }
}
