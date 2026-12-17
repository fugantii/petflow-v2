"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

interface LgpdFirstAccessModalProps {
  open: boolean;
  profileType: "STAFF" | "TUTOR";
  termVersion: string;
  title: string;
  termHtml: string;
  tenantName: string;
}

export function LgpdFirstAccessModal({
  open,
  profileType,
  termVersion,
  title,
  termHtml,
  tenantName,
}: LgpdFirstAccessModalProps) {
  const router = useRouter();
  const [dismissed, setDismissed] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open || dismissed) {
    return null;
  }

  async function handleConfirm() {
    if (!accepted) {
      setError(
        "Marque a caixa de confirmação para continuar acessando o sistema."
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/user/accept-lgpd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accepted: true,
          marketingOptIn: profileType === "TUTOR" ? marketingOptIn : false,
        }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setError(
          data.error ?? "Não foi possível registrar seu aceite no momento."
        );
        return;
      }

      setDismissed(true);
      router.refresh();
    } catch {
      setError("Falha de conexão ao registrar seu aceite. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lgpd-first-access-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-6 print:hidden"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[#E6D9C8] bg-[#FAF6F0] px-5 py-4 sm:px-7">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#7C4A21] text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#7C4A21]">
              Conformidade LGPD • {tenantName} • Versão {termVersion}
            </p>
            <h2
              id="lgpd-first-access-title"
              className="text-base font-bold text-[#3E2723] sm:text-lg"
            >
              {title}
            </h2>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">
          <div
            className="rounded-2xl border border-[#E8DDD0] bg-[#FAF6F0]/60 p-4 sm:p-5"
            dangerouslySetInnerHTML={{ __html: termHtml }}
          />
        </div>

        <div className="space-y-3 border-t border-[#E6D9C8] bg-[#FFFFFF] px-5 py-4 sm:px-7">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#3E2723] sm:text-sm">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#DFD2C0] accent-[#7C4A21]"
            />
            <span className="font-medium">
              Li e confirmo ciência do Termo de Uso e Aviso de Privacidade
              (obrigatório).
            </span>
          </label>

          {profileType === "TUTOR" ? (
            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#6D4C41]">
              <input
                type="checkbox"
                checked={marketingOptIn}
                onChange={(e) => setMarketingOptIn(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#DFD2C0] accent-[#7C4A21]"
              />
              <span>
                Aceito receber novidades, dicas e comunicações promocionais da
                creche (opcional — não afeta o uso do portal).
              </span>
            </label>
          ) : null}

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800">
              {error}
            </div>
          ) : null}

          <button
            type="button"
            disabled={submitting || !accepted}
            onClick={handleConfirm}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#653B19] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            {submitting
              ? "Registrando confirmação..."
              : "Confirmar e Acessar o Sistema"}
          </button>
        </div>
      </div>
    </div>
  );
}
