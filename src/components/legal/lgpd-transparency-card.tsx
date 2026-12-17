"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, ShieldCheck, X } from "lucide-react";

interface LgpdTransparencyCardProps {
  profileType: "STAFF" | "TUTOR";
  termVersion: string;
  acceptedAtIso: string | null;
  marketingOptIn: boolean;
  termTitle: string;
  termHtml: string;
  dpoEmail: string | null;
  tenantName: string;
}

export function LgpdTransparencyCard({
  profileType,
  termVersion,
  acceptedAtIso,
  marketingOptIn: initialMarketingOptIn,
  termTitle,
  termHtml,
  dpoEmail,
  tenantName,
}: LgpdTransparencyCardProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(initialMarketingOptIn);
  const [savingOptIn, setSavingOptIn] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const formattedDate = acceptedAtIso
    ? new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(acceptedAtIso))
    : "Pendente";

  async function handleToggleMarketing(nextValue: boolean) {
    setSavingOptIn(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/user/accept-lgpd", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketingOptIn: nextValue }),
      });
      if (res.ok) {
        setMarketingOptIn(nextValue);
        setFeedback("Preferência de comunicações atualizada.");
        router.refresh();
      } else {
        setFeedback("Não foi possível atualizar a preferência.");
      }
    } catch {
      setFeedback("Falha de conexão ao atualizar preferência.");
    } finally {
      setSavingOptIn(false);
    }
  }

  return (
    <>
      <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-4 shadow-xs sm:p-5 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#3E2723]">
                Privacidade & Termos (LGPD)
              </h3>
              <p className="mt-0.5 text-xs text-[#6D4C41]">
                Versão aceita: <strong>{termVersion}</strong> • Confirmado em:{" "}
                <strong>{formattedDate}</strong>
              </p>
              <p className="mt-1 text-xs text-[#6D4C41]">
                Solicitações de dados (Art. 18 LGPD): fale com a administração
                de <strong>{tenantName}</strong>
                {dpoEmail ? ` (${dpoEmail})` : ""}.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]"
          >
            <FileText className="h-3.5 w-3.5" />
            Ler Termo Completo
          </button>
        </div>

        {profileType === "TUTOR" ? (
          <div className="mt-3 border-t border-[#EFE6DA] pt-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#3E2723]">
              <input
                type="checkbox"
                checked={marketingOptIn}
                disabled={savingOptIn}
                onChange={(e) => handleToggleMarketing(e.target.checked)}
                className="h-4 w-4 rounded border-[#DFD2C0] accent-[#7C4A21]"
              />
              <span>
                Receber novidades, dicas e comunicações promocionais da creche
                (opcional)
              </span>
            </label>
            {feedback ? (
              <p className="mt-1 text-[11px] font-medium text-[#7C4A21]">
                {feedback}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E6D9C8] bg-[#FAF6F0] px-5 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#7C4A21]">
                  {termVersion} • Aceito em {formattedDate}
                </p>
                <h3 className="text-base font-bold text-[#3E2723]">
                  {termTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#EFE6DA]"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              <div
                className="rounded-2xl border border-[#E8DDD0] bg-[#FAF6F0]/50 p-4"
                dangerouslySetInnerHTML={{ __html: termHtml }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
