"use client";

import { useState } from "react";
import { CheckCircle2, FileCheck2, Printer, ShieldCheck } from "lucide-react";

export interface PublicCommercialDocData {
  token: string;
  type: "PROPOSAL" | "SAAS_CONTRACT" | string;
  status: string;
  title: string;
  recipientCompanyName: string;
  recipientContactName: string;
  recipientEmail: string;
  contentHtml: string;
  verificationCode: string;
  expiresAtIso: string | null;
  acceptedAtIso: string | null;
  acceptedByName: string | null;
  acceptedByRole: string | null;
  acceptedByDocumentMasked: string | null;
}

export function PublicCommercialDocumentClient({
  doc,
}: {
  doc: PublicCommercialDocData;
}) {
  const [status, setStatus] = useState(doc.status);
  const [acceptedAtIso, setAcceptedAtIso] = useState(doc.acceptedAtIso);
  const [acceptedByName, setAcceptedByName] = useState(
    doc.acceptedByName ?? doc.recipientContactName
  );
  const [acceptedByRole, setAcceptedByRole] = useState(
    doc.acceptedByRole ?? ""
  );
  const [acceptedByEmail, setAcceptedByEmail] = useState(doc.recipientEmail);
  const [documentNumber, setDocumentNumber] = useState("");
  const [acceptedByDocMasked, setAcceptedByDocMasked] = useState(
    doc.acceptedByDocumentMasked ?? ""
  );
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedDpa, setAcceptedDpa] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isContract = doc.type === "SAAS_CONTRACT";
  const isExpired =
    status === "EXPIRED" ||
    (doc.expiresAtIso !== null &&
      new Date(doc.expiresAtIso) < new Date() &&
      status !== "ACCEPTED");
  const isCancelled = status === "CANCELLED";
  const isAccepted = status === "ACCEPTED";

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/public/commercial/${doc.token}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acceptedByName,
          acceptedByRole,
          acceptedByEmail,
          documentNumber,
          acceptedTerms,
          acceptedDpa: isContract ? acceptedDpa : true,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        acceptedAt?: string;
        acceptedByDocumentMasked?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Não foi possível registrar o aceite.");
        return;
      }

      setStatus("ACCEPTED");
      setAcceptedAtIso(data.acceptedAt ?? new Date().toISOString());
      setAcceptedByDocMasked(data.acceptedByDocumentMasked ?? "");
    } catch {
      setError("Falha de conexão ao registrar o aceite eletrônico.");
    } finally {
      setSubmitting(false);
    }
  }

  const formattedAcceptedAt = acceptedAtIso
    ? new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(acceptedAtIso))
    : "";

  return (
    <div className="min-h-screen bg-[#FAF6F0] px-4 py-8 text-[#3E2723] print:bg-white print:p-0">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] px-5 py-4 shadow-xs print:hidden">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#7C4A21]">
                PetFlow • {isContract ? "Contrato SaaS & DPA" : "Proposta Comercial"}
              </p>
              <h1 className="text-base font-bold text-[#3E2723]">
                {doc.recipientCompanyName}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]"
          >
            <Printer className="h-4 w-4" />
            Imprimir / Salvar PDF
          </button>
        </div>

        <div className="rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-sm sm:p-10 print:border-none print:p-0 print:shadow-none">
          <div dangerouslySetInnerHTML={{ __html: doc.contentHtml }} />
        </div>

        {isAccepted ? (
          <div className="rounded-3xl border border-emerald-300 bg-emerald-50 p-6 text-emerald-950 shadow-xs">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
              <div className="space-y-1 text-sm">
                <h2 className="text-base font-bold">
                  Aceite Eletrônico Confirmado
                </h2>
                <p>
                  <strong>Responsável:</strong> {acceptedByName}
                  {acceptedByRole ? ` (${acceptedByRole})` : ""} •{" "}
                  <strong>Documento:</strong> {acceptedByDocMasked}
                </p>
                <p>
                  <strong>Data/Hora:</strong> {formattedAcceptedAt} •{" "}
                  <strong>Código de Verificação (SHA-256):</strong>{" "}
                  <code className="rounded bg-white px-2 py-0.5 font-mono text-xs">
                    {doc.verificationCode}
                  </code>
                </p>
              </div>
            </div>
          </div>
        ) : isCancelled ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-900 print:hidden">
            Este documento foi cancelado pelo emitente e não está mais
            disponível para aceite.
          </div>
        ) : isExpired ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 print:hidden">
            O prazo de validade deste documento expirou. Solicite uma nova via
            atualizada à equipe PetFlow.
          </div>
        ) : (
          <form
            onSubmit={handleAccept}
            className="space-y-4 rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-sm sm:p-8 print:hidden"
          >
            <div className="flex items-center gap-2.5 border-b border-[#EFE6DA] pb-3">
              <ShieldCheck className="h-5 w-5 text-[#7C4A21]" />
              <h2 className="text-base font-bold text-[#3E2723]">
                Confirmar Aceite Eletrônico
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Nome completo do responsável legal *
                </label>
                <input
                  required
                  value={acceptedByName}
                  onChange={(e) => setAcceptedByName(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Cargo / Função *
                </label>
                <input
                  required
                  value={acceptedByRole}
                  onChange={(e) => setAcceptedByRole(e.target.value)}
                  placeholder="Ex: Sócio-Administrador(a)"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  E-mail corporativo *
                </label>
                <input
                  type="email"
                  required
                  value={acceptedByEmail}
                  onChange={(e) => setAcceptedByEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  CPF ou CNPJ *
                </label>
                <input
                  required
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  placeholder="Somente números ou formatado"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21] focus:bg-white"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#3E2723] sm:text-sm">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#7C4A21]"
                />
                <span>
                  Li integralmente e concordo com os termos, valores e condições
                  deste documento.
                </span>
              </label>

              {isContract ? (
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#3E2723] sm:text-sm">
                  <input
                    type="checkbox"
                    checked={acceptedDpa}
                    onChange={(e) => setAcceptedDpa(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#7C4A21]"
                  />
                  <span>
                    Declaro ciência e concordância com o{" "}
                    <strong>Anexo I — Acordo de Tratamento de Dados (LGPD/DPA)</strong>.
                  </span>
                </label>
              ) : null}
            </div>

            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#653B19] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting
                ? "Registrando aceite eletrônico..."
                : "Confirmar Aceite Eletrônico"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
