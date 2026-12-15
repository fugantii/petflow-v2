"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  MailCheck,
  MailWarning,
  Send,
  X,
} from "lucide-react";

export interface AdminPasswordTarget {
  userId: string;
  name: string;
  email: string;
}

type ConfirmMode = "initial" | "reset";

interface PasswordActionResult {
  mode: ConfirmMode;
  email: string;
  recipientName: string;
  emailSent: boolean;
  emailError?: string;
  tempPassword?: string;
  loginUrl?: string;
  resetUrl?: string;
  whatsappText: string;
}

export function useAdminPasswordManager() {
  const [confirmState, setConfirmState] = useState<{
    mode: ConfirmMode;
    target: AdminPasswordTarget;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [result, setResult] = useState<PasswordActionResult | null>(null);

  function requestInitialPassword(target: AdminPasswordTarget) {
    setErrorText(null);
    setConfirmState({ mode: "initial", target });
  }

  function requestPasswordReset(target: AdminPasswordTarget) {
    setErrorText(null);
    setConfirmState({ mode: "reset", target });
  }

  async function executeConfirmed() {
    if (!confirmState) return;
    setSubmitting(true);
    setErrorText(null);

    const endpoint =
      confirmState.mode === "initial"
        ? `/api/admin/users/${confirmState.target.userId}/resend-initial-password`
        : `/api/admin/users/${confirmState.target.userId}/send-password-reset`;

    try {
      const res = await fetch(endpoint, { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        setErrorText(body?.error || "Não foi possível concluir a solicitação.");
        setSubmitting(false);
        return;
      }

      setResult({
        mode: confirmState.mode,
        email: body.email,
        recipientName: body.recipientName,
        emailSent: Boolean(body.emailSent),
        emailError: body.emailError,
        tempPassword: body.tempPassword,
        loginUrl: body.loginUrl,
        resetUrl: body.resetUrl,
        whatsappText: body.whatsappText,
      });
      setConfirmState(null);
    } catch {
      setErrorText("Erro de conexão ao processar a solicitação.");
    } finally {
      setSubmitting(false);
    }
  }

  return {
    confirmState,
    submitting,
    errorText,
    result,
    requestInitialPassword,
    requestPasswordReset,
    cancelConfirm: () => {
      if (!submitting) {
        setConfirmState(null);
        setErrorText(null);
      }
    },
    executeConfirmed,
    closeResult: () => setResult(null),
  };
}

interface AdminPasswordButtonsProps {
  target: AdminPasswordTarget;
  onResendInitial: (target: AdminPasswordTarget) => void;
  onSendReset: (target: AdminPasswordTarget) => void;
  compact?: boolean;
}

export function AdminPasswordButtons({
  target,
  onResendInitial,
  onSendReset,
  compact = false,
}: AdminPasswordButtonsProps) {
  const baseClass = compact
    ? "inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2 py-1 text-[11px] font-medium text-[#3E2723] transition hover:bg-[#FAF6F0]"
    : "inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3E2723] transition hover:bg-[#FAF6F0]";

  return (
    <>
      <button
        type="button"
        onClick={() => onResendInitial(target)}
        title="Gerar nova senha inicial temporária e enviar por e-mail"
        className={baseClass}
      >
        <KeyRound className="h-3.5 w-3.5 text-[#7C4A21]" />
        Reenviar Senha Inicial
      </button>
      <button
        type="button"
        onClick={() => onSendReset(target)}
        title="Enviar link de troca de senha válido por 24 horas"
        className={baseClass}
      >
        <Send className="h-3.5 w-3.5 text-[#7C4A21]" />
        Enviar Troca de Senha
      </button>
    </>
  );
}

interface AdminPasswordModalsProps {
  manager: ReturnType<typeof useAdminPasswordManager>;
}

export function AdminPasswordModals({ manager }: AdminPasswordModalsProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  async function copyToClipboard(text: string, fieldKey: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldKey);
      setTimeout(() => {
        setCopiedField((prev) => (prev === fieldKey ? null : prev));
      }, 2500);
    } catch {
      // Ignora caso navegador bloqueie clipboard
    }
  }

  return (
    <>
      {manager.confirmState ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="text-base font-semibold text-[#3E2723]">
                {manager.confirmState.mode === "initial"
                  ? "Reenviar Senha Inicial"
                  : "Enviar Link de Troca de Senha"}
              </h3>
              <button
                type="button"
                onClick={manager.cancelConfirm}
                disabled={manager.submitting}
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-[#3E2723]">
              <p>
                Confirma a ação para{" "}
                <strong>{manager.confirmState.target.name}</strong> (
                <span className="text-[#6D4C41]">
                  {manager.confirmState.target.email}
                </span>
                )?
              </p>

              <p className="rounded-xl bg-[#FAF6F0] p-3 text-xs text-[#6D4C41]">
                {manager.confirmState.mode === "initial"
                  ? "Será gerada uma nova senha inicial temporária (PetFlow@XXXX), a senha atual será substituída e um e-mail com as credenciais será enviado."
                  : "Links anteriores não utilizados serão invalidados e um novo link de redefinição válido por 24 horas será enviado por e-mail."}
              </p>

              {manager.errorText ? (
                <div className="rounded-xl border border-[#E5B8B2] bg-[#FDF3F2] px-3 py-2 text-xs text-[#8E2A20]">
                  {manager.errorText}
                </div>
              ) : null}
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
              <button
                type="button"
                onClick={manager.cancelConfirm}
                disabled={manager.submitting}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={manager.executeConfirmed}
                disabled={manager.submitting}
                className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
              >
                {manager.submitting
                  ? "Processando..."
                  : manager.confirmState.mode === "initial"
                    ? "Gerar e Enviar Senha"
                    : "Enviar Link por E-mail"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {manager.result ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="text-base font-semibold text-[#3E2723]">
                {manager.result.mode === "initial"
                  ? "Nova Senha Inicial Gerada"
                  : "Link de Troca de Senha Criado"}
              </h3>
              <button
                type="button"
                onClick={manager.closeResult}
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {manager.result.emailSent ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#CFE2C8] bg-[#F3F9F0] p-3 text-xs text-[#2B5924]">
                  <MailCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      E-mail enviado com sucesso para {manager.result.email}
                    </p>
                    <p className="mt-0.5">
                      Caso prefira, você também pode copiar e enviar pelo WhatsApp abaixo.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  <MailWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <p className="font-semibold">
                      Acesso atualizado, mas o e-mail não foi enviado automaticamente.
                    </p>
                    {manager.result.emailError ? (
                      <p className="mt-0.5 text-[11px]">
                        Motivo: {manager.result.emailError}
                      </p>
                    ) : null}
                    <p className="mt-1 font-medium">
                      Use o botão abaixo para copiar os dados e enviar pelo WhatsApp.
                    </p>
                  </div>
                </div>
              )}

              {manager.result.mode === "initial" && manager.result.tempPassword ? (
                <div className="space-y-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-3.5 text-xs text-[#3E2723]">
                  <p className="font-semibold text-[#7C4A21]">
                    Exibido uma única vez — anote ou copie agora:
                  </p>
                  <p>
                    <strong>Usuário:</strong> {manager.result.recipientName} (
                    {manager.result.email})
                  </p>
                  <p>
                    <strong>Senha temporária:</strong>{" "}
                    <code className="rounded bg-white px-2 py-0.5 font-bold text-[#7C4A21] border border-[#DFD2C0]">
                      {manager.result.tempPassword}
                    </code>
                  </p>
                  {manager.result.loginUrl ? (
                    <p className="break-all">
                      <strong>Link:</strong> {manager.result.loginUrl}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {manager.result.mode === "reset" && manager.result.resetUrl ? (
                <div className="space-y-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-3.5 text-xs text-[#3E2723]">
                  <p className="font-semibold text-[#7C4A21]">
                    Link válido por 24 horas:
                  </p>
                  <p className="break-all rounded-lg border border-[#DFD2C0] bg-white p-2 text-[11px] text-[#3E2723]">
                    {manager.result.resetUrl}
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                {manager.result.mode === "reset" && manager.result.resetUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(manager.result!.resetUrl!, "reset-link")
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                  >
                    {copiedField === "reset-link" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        Link copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#7C4A21]" />
                        Copiar link de redefinição
                      </>
                    )}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() =>
                    copyToClipboard(manager.result!.whatsappText, "whatsapp")
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
                >
                  {copiedField === "whatsapp" ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copiado para WhatsApp!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {manager.result.mode === "initial"
                        ? "Copiar acesso (para WhatsApp)"
                        : "Copiar mensagem (para WhatsApp)"}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
