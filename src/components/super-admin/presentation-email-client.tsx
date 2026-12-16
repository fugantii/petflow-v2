"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  FileSpreadsheet,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { MailProviderInfo } from "@/lib/mailer";

interface PresentationEmailClientProps {
  appBaseUrl: string;
  mailProviderInfo: MailProviderInfo;
}

function buildDefaultHtml(appBaseUrl: string): string {
  const presentationUrl = `${appBaseUrl}/apresentacao`;
  const loginUrl = `${appBaseUrl}/login/happydog-homolog`;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:24px;background-color:#FAF6F0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#3E2723;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E6D9C8;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background-color:#7C4A21;padding:24px 28px;color:#FFFFFF;">
        <p style="margin:0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">PetFlow × HappyDog</p>
        <h1 style="margin:6px 0 0 0;font-size:21px;font-weight:700;color:#FFFFFF;">Apresentação do Sistema &amp; Ambiente de Testes</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;">
          Olá, <strong>Teila, Dany e Dra. Camila</strong>! Tudo bem?
        </p>
        <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#6D4C41;">
          Preparamos com muito carinho o ambiente da <strong>PetFlow</strong> exclusivo para a realidade das unidades <strong>HappyDog (Paulo Franco)</strong> e <strong>HappyDoguinhos (Camândulas)</strong>, conectando tutores, pátio, banho, veterinária e gestão financeira em um único lugar.
        </p>

        <div style="margin:20px 0;padding:18px;background-color:#FAF6F0;border:1px solid #E6D9C8;border-radius:12px;text-align:center;">
          <p style="margin:0 0 8px 0;font-size:13px;font-weight:700;color:#7C4A21;text-transform:uppercase;">Vídeo Narrado + Tour Visual das Telas</p>
          <p style="margin:0 0 14px 0;font-size:13px;color:#3E2723;">Assista à apresentação rápida (2 min) e explore os prints reais de cada perfil e funcionalidade:</p>
          <a href="${presentationUrl}" style="display:inline-block;background-color:#7C4A21;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px;">
            Assistir ao Vídeo e Ver o Tour Completo das Telas
          </a>
        </div>

        <div style="margin:20px 0;padding:18px;background-color:#FFFFFF;border:1px solid #DFD2C0;border-radius:12px;">
          <p style="margin:0 0 8px 0;font-size:13px;font-weight:700;color:#7C4A21;text-transform:uppercase;">Acesso Direto ao Ambiente de Testes</p>
          <p style="margin:0 0 10px 0;font-size:13px;color:#3E2723;">
            Link de acesso: <a href="${loginUrl}" style="color:#7C4A21;font-weight:600;">${loginUrl}</a>
          </p>
          <p style="margin:0 0 6px 0;font-size:13px;color:#3E2723;"><strong>Acessos principais das sócias (senha: <code style="background:#FAF6F0;padding:2px 6px;border-radius:4px;">Happy@2026</code>):</strong></p>
          <ul style="margin:6px 0 10px 18px;padding:0;font-size:13px;line-height:1.7;color:#3E2723;">
            <li><strong>Dany:</strong> dany@happydog-homolog.com.br</li>
            <li><strong>Teila:</strong> teila@happydog-homolog.com.br</li>
            <li><strong>Dra. Camila:</strong> camila.vet@happydog-homolog.com.br</li>
          </ul>
          <p style="margin:0;font-size:12px;color:#6D4C41;">
            Em anexo enviamos a planilha completa (<strong>acessos-happydog-homolog.xlsx</strong>) com os logins da equipe — incluindo o novo acesso de <strong>Coordenador (Administrativo)</strong> (<code>coordenador@happydog-homolog.com.br</code>), Monitor, Banho e Modo TV — e os 10 tutores de demonstração.
          </p>
        </div>

        <p style="margin:18px 0 8px 0;font-size:14px;font-weight:700;color:#3E2723;">Destaques recém-prontos para vocês testarem em poucos minutos:</p>
        <ul style="margin:0 0 20px 18px;padding:0;font-size:13px;line-height:1.7;color:#6D4C41;">
          <li><strong>Diária de Hotel 24h com hora adicional:</strong> cálculo automático de diárias, tolerância e reservas pelo portal;</li>
          <li><strong>Contratos &amp; Aditivos automáticos:</strong> geração automática na matrícula e no Hotel com assinatura digital por IP;</li>
          <li><strong>Portaria em 1 toque + Modo TV no Pátio:</strong> botão &ldquo;Tutor chegou&rdquo; sem GPS invasivo, alertas sonoros e chamadas do Banho;</li>
          <li><strong>Faltas Justificáveis com Reposição:</strong> crédito automático para o tutor agendar nova data e aprovação em 1 clique;</li>
          <li><strong>Pix Valor Exato (Taxa Zero) + Financeiro:</strong> <em>Validação prévia</em>, <em>Detalhar despesas</em>, <em>Fechamento antecipado</em> e Livro-Caixa Contábil (CSV/PDF);</li>
          <li><strong>Painel de Inteligência, Feriados &amp; Aniversariantes:</strong> picos de portaria, radar de feriados, parabéns no mês e assistente <strong>nescAU com IA</strong>.</li>
        </ul>

        <p style="margin:0;font-size:14px;line-height:1.6;color:#3E2723;">
          Um abraço,<br />
          <strong>Igor Fuganti — PetFlow</strong>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildDefaultText(appBaseUrl: string): string {
  const presentationUrl = `${appBaseUrl}/apresentacao`;
  const loginUrl = `${appBaseUrl}/login/happydog-homolog`;

  return [
    "Olá, Teila, Dany e Dra. Camila! Tudo bem?",
    "",
    "Preparamos o ambiente da PetFlow exclusivo para a HappyDog (Paulo Franco) e HappyDoguinhos (Camândulas), conectando tutores, pátio, banho, veterinária e gestão financeira em um único lugar.",
    "",
    "1) VÍDEO NARRADO + TOUR VISUAL DAS TELAS (2 min):",
    presentationUrl,
    "",
    "2) ACESSO DIRETO AO AMBIENTE DE TESTES (HappyDog Homolog):",
    loginUrl,
    "",
    "Acessos principais das sócias (senha: Happy@2026):",
    "- Dany: dany@happydog-homolog.com.br",
    "- Teila: teila@happydog-homolog.com.br",
    "- Dra. Camila: camila.vet@happydog-homolog.com.br",
    "",
    "Segue em anexo a planilha completa (acessos-happydog-homolog.xlsx) com todos os perfis — incluindo o novo acesso de Coordenador (Administrativo): coordenador@happydog-homolog.com.br — além de Monitor, Banho, TV do pátio e os 10 tutores de exemplo.",
    "",
    "Destaques recém-prontos para testar em poucos minutos:",
    "• Diária de Hotel 24h com hora adicional e horários previstos",
    "• Contratos e Aditivos automáticos (Creche e Hotel) com assinatura digital",
    "• Portaria em 1 toque ('Tutor chegou' sem GPS) + Modo TV no Pátio",
    "• Faltas Justificáveis com crédito e solicitação de Reposição pelo tutor",
    "• Pix Valor Exato (Taxa Zero) + Validação prévia + Detalhar despesas + Fechamento antecipado",
    "• Painel de Inteligência & Feriados, Aniversariantes do Mês e assistente nescAU com IA",
    "• Livro-Caixa Contábil (Entradas × Saídas + CSV/PDF) e RH integrado",
    "",
    "Um abraço,",
    "Igor Fuganti — PetFlow",
  ].join("\n");
}

export function PresentationEmailClient({
  appBaseUrl,
  mailProviderInfo,
}: PresentationEmailClientProps) {
  const [recipients, setRecipients] = useState("");
  const [subject, setSubject] = useState(
    "PetFlow × HappyDog — Apresentação do Sistema, Vídeo e Acessos ao Ambiente de Testes"
  );
  const [htmlBody, setHtmlBody] = useState(() => buildDefaultHtml(appBaseUrl));
  const [textBody, setTextBody] = useState(() => buildDefaultText(appBaseUrl));
  const [attachSpreadsheet, setAttachSpreadsheet] = useState(true);
  const [viewMode, setViewMode] = useState<"preview" | "edit">("preview");

  const [isSending, setIsSending] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleCopyText() {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${textBody}`);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível copiar para a área de transferência.",
      });
    }
  }

  async function handleSendEmail(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!recipients.trim()) {
      setFeedback({
        type: "error",
        text: "Informe ao menos um e-mail destinatário.",
      });
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch("/api/super-admin/send-presentation-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipients,
          subject,
          htmlBody,
          textBody,
          attachSpreadsheet,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Erro ao enviar e-mail.",
        });
      } else {
        setFeedback({
          type: "success",
          text: data.message ?? "E-mail enviado com sucesso!",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de rede ao tentar enviar o e-mail.",
      });
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3E2723]">
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#3E2723]">
                Disparador de E-mail de Apresentação (PetFlow × HappyDog)
              </h1>
              <p className="text-xs text-[#6D4C41]">
                Envie o convite executivo com link do vídeo, acessos e planilha em anexo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/downloads/acessos-happydog-homolog.xlsx"
              download
              className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#7C4A21]" />
              Baixar Planilha (.xlsx)
            </a>
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D9C8] bg-white px-3.5 py-2 text-xs font-semibold text-[#7C4A21] hover:bg-[#FAF6F0]"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar ao Super-Admin
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8">
        {feedback ? (
          <div
            className={`mb-6 rounded-2xl border px-4 py-3 text-sm font-medium ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            {feedback.text}
          </div>
        ) : null}

        <form onSubmit={handleSendEmail} className="grid gap-6 lg:grid-cols-12">
          {/* Coluna Esquerda: Destinatários & Controles */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
                  Destinatários (separados por vírgula)
                </label>
                <textarea
                  rows={3}
                  value={recipients}
                  onChange={(e) => setRecipients(e.target.value)}
                  placeholder="ex: teila@happydog.com.br, dany@happydog.com.br, camila@happydog.com.br"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
                  Assunto do E-mail
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-3 text-xs text-[#3E2723]">
                <input
                  type="checkbox"
                  checked={attachSpreadsheet}
                  onChange={(e) => setAttachSpreadsheet(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#7C4A21]"
                />
                <span>
                  <strong>Anexar planilha Excel de logins e senhas</strong>
                  <span className="block text-[#6D4C41]">
                    Arquivo: acessos-happydog-homolog.xlsx
                  </span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-[#6D4C41]">
                    Para filtros corporativos muito restritivos, você pode desmarcar o anexo — o link para download da planilha já está incluído na página de apresentação.
                  </span>
                </span>
              </label>

              <div className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-3.5 text-xs text-[#3E2723]">
                <div className="flex items-center gap-2 font-bold text-[#7C4A21]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Status Anti-Spam &amp; Entregabilidade</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#6D4C41]">
                  Provedor ativo:{" "}
                  <strong className="text-[#3E2723]">
                    {mailProviderInfo.provider === "resend"
                      ? "Domínio Autenticado (Resend)"
                      : mailProviderInfo.provider === "gmail"
                        ? "Gmail SMTP"
                        : "Não configurado"}
                  </strong>{" "}
                  ({mailProviderInfo.label}).
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#6D4C41]">
                  O envio é realizado <strong>individualmente por destinatário</strong> (1 e-mail por vez, sem expor lista em Cópia/To), com Reply-To, versão texto puro e identificador único por mensagem.
                </p>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="submit"
                  disabled={isSending}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#653B19] disabled:opacity-60"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Enviando individualmente...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Enviar E-mail Agora (
                      {mailProviderInfo.provider === "resend"
                        ? "via Resend"
                        : "via Gmail SMTP"}
                      )
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleCopyText}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#7C4A21] bg-white px-4 py-2.5 text-xs font-bold text-[#7C4A21] transition hover:bg-[#FAF6F0]"
                >
                  {copiedText ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-700" />
                      Texto Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copiar Texto do E-mail (para colar no Gmail / WhatsApp)
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Coluna Direita: Preview & Edição */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE6DA] pb-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode("preview")}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      viewMode === "preview"
                        ? "bg-[#7C4A21] text-white"
                        : "bg-[#FAF6F0] text-[#6D4C41]"
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Pré-visualização HTML
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("edit")}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      viewMode === "edit"
                        ? "bg-[#7C4A21] text-white"
                        : "bg-[#FAF6F0] text-[#6D4C41]"
                    }`}
                  >
                    Editar HTML &amp; Texto Puro
                  </button>
                </div>
                <span className="text-[11px] text-[#6D4C41]">
                  URL base: {appBaseUrl}
                </span>
              </div>

              {viewMode === "preview" ? (
                <div className="overflow-hidden rounded-xl border border-[#E6D9C8]">
                  <iframe
                    title="Pré-visualização do E-mail"
                    srcDoc={htmlBody}
                    className="h-[640px] w-full bg-[#FAF6F0]"
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#7C4A21]">
                      Texto Puro (Fallback + Cópia WhatsApp/Gmail)
                    </label>
                    <textarea
                      rows={12}
                      value={textBody}
                      onChange={(e) => setTextBody(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] p-3 font-mono text-xs text-[#3E2723] outline-none focus:border-[#7C4A21]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#7C4A21]">
                      Corpo HTML Responsivo
                    </label>
                    <textarea
                      rows={12}
                      value={htmlBody}
                      onChange={(e) => setHtmlBody(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] p-3 font-mono text-xs text-[#3E2723] outline-none focus:border-[#7C4A21]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
