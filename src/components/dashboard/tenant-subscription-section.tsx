"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  BadgeDollarSign,
  Check,
  Copy,
  Paperclip,
  QrCode,
  Sparkles,
  X,
} from "lucide-react";
import { formatDateBR } from "@/lib/date";

export interface TenantSubscriptionInvoiceItem {
  id: string;
  referenceMonth: string;
  description: string;
  amount: number;
  dueDate: string;
  status: string;
  paidAt: string | null;
  paymentProofStatus: string;
  paymentProofUploadedAt: string | null;
  adminNote: string | null;
  pixCode: string | null;
}

export interface TenantSubscriptionProps {
  planName: string;
  isBillable: boolean;
  monthlyFee: number;
  billingStatus: string;
  nescauModules: {
    enabledForTutors: boolean;
    pausedForTutorsByTenant: boolean;
    enabledForStaff: boolean;
    basicFaq: boolean;
    operations: boolean;
    financial: boolean;
    proactive: boolean;
    marketRadar: boolean;
  };
  invoices: TenantSubscriptionInvoiceItem[];
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatBRL(v: number) {
  return brl.format(Number.isFinite(v) ? v : 0);
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  ACTIVE: { label: "Em dia", cls: "bg-emerald-100 text-emerald-800" },
  TRIAL: { label: "Período de Teste", cls: "bg-sky-100 text-sky-800" },
  EXEMPT: { label: "Homologação / Isento", cls: "bg-amber-100 text-amber-800" },
  OVERDUE: { label: "Em atraso", cls: "bg-red-100 text-red-800" },
  PAUSED: { label: "Pausado", cls: "bg-stone-200 text-stone-700" },
};

export function TenantSubscriptionSection({
  planName,
  isBillable,
  monthlyFee,
  billingStatus,
  nescauModules,
  invoices,
}: TenantSubscriptionProps) {
  const router = useRouter();
  const [showTutors, setShowTutors] = useState(
    !nescauModules.pausedForTutorsByTenant
  );
  const [toggling, setToggling] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [pixModalInvoice, setPixModalInvoice] =
    useState<TenantSubscriptionInvoiceItem | null>(null);
  const [pixQrUrl, setPixQrUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!pixModalInvoice?.pixCode) {
      setPixQrUrl(null);
      return;
    }
    QRCode.toDataURL(pixModalInvoice.pixCode, {
      width: 240,
      margin: 1,
      color: { dark: "#3E2723", light: "#FFFFFF" },
    })
      .then(setPixQrUrl)
      .catch(() => setPixQrUrl(null));
  }, [pixModalInvoice]);

  const effectiveStatusKey = !isBillable
    ? "EXEMPT"
    : invoices.some((i) => i.status === "OVERDUE")
      ? "OVERDUE"
      : invoices.some((i) => i.status === "PENDING")
        ? "PENDING_INV"
        : billingStatus;

  const badge =
    effectiveStatusKey === "PENDING_INV"
      ? { label: "Aguardando pagamento", cls: "bg-amber-100 text-amber-800" }
      : STATUS_BADGE[effectiveStatusKey] ?? {
          label: billingStatus,
          cls: "bg-stone-100 text-stone-700",
        };

  async function handleToggleTutors(nextShow: boolean) {
    setToggling(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/tenant/nescau-tutor-toggle", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ showNescauForTutors: nextShow }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Erro ao atualizar exibição da nescAU.",
        });
      } else {
        setShowTutors(nextShow);
        setFeedback({
          type: "success",
          text: nextShow
            ? "nescAU ativada no Portal do Tutor."
            : "nescAU pausada para tutores (equipe interna continua ativa).",
        });
        router.refresh();
      }
    } finally {
      setToggling(false);
    }
  }

  async function handleProofUpload(invoiceId: string, file: File | null) {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "O comprovante deve ter no máximo 3MB.",
      });
      return;
    }

    setUploadingId(invoiceId);
    setFeedback(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Falha ao ler arquivo."));
        reader.readAsDataURL(file);
      });

      const res = await fetch(
        `/api/tenant/billing/invoices/${invoiceId}/proof`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ proofDataUrl: dataUrl }),
        }
      );
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Erro ao enviar comprovante.",
        });
      } else {
        setFeedback({
          type: "success",
          text: json.message ?? "Comprovante enviado!",
        });
        router.refresh();
      }
    } catch {
      setFeedback({ type: "error", text: "Erro ao processar arquivo." });
    } finally {
      setUploadingId(null);
    }
  }

  const activeChips = [
    nescauModules.enabledForTutors ? "Portal do Tutor" : null,
    nescauModules.enabledForStaff ? "Equipe Interna" : null,
    nescauModules.basicFaq ? "Nível 1: Dúvidas & FAQ" : null,
    nescauModules.operations ? "Nível 2: Operacional" : null,
    nescauModules.financial ? "Nível 3: Financeiro Executivo" : null,
    nescauModules.proactive ? "Nível 4: Central Proativa" : null,
    nescauModules.marketRadar ? "Nível 4b: Radar de Mercado" : null,
  ].filter(Boolean) as string[];

  return (
    <section className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BadgeDollarSign className="h-5 w-5 text-[#7C4A21]" />
            <h2 className="text-lg font-semibold text-[#3E2723]">
              Minha Assinatura PetFlow
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#6D4C41]">
            Plano contratado, módulos da nescAU liberados e faturas da plataforma PetFlow.
          </p>
        </div>

        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.cls}`}>
          {badge.label}
        </span>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-4">
          <p className="text-xs text-[#6D4C41]">Plano Atual</p>
          <p className="mt-1 text-base font-bold text-[#3E2723]">{planName}</p>
        </div>
        <div className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-4">
          <p className="text-xs text-[#6D4C41]">Mensalidade</p>
          <p className="mt-1 text-base font-bold text-[#7C4A21]">
            {isBillable ? formatBRL(monthlyFee) : "Isento (Homologação)"}
          </p>
        </div>
        <div className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/70 p-4">
          <p className="text-xs text-[#6D4C41]">Módulos nescAU no Plano</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {activeChips.length === 0 ? (
              <span className="text-xs text-[#6D4C41]">Desativada no plano</span>
            ) : (
              activeChips.map((c) => (
                <span
                  key={c}
                  className="rounded-md bg-[#EFE6DA] px-2 py-0.5 text-[11px] font-medium text-[#7C4A21]"
                >
                  {c}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {nescauModules.enabledForTutors && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-4">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 text-[#7C4A21]" />
            <div>
              <p className="text-sm font-semibold text-[#3E2723]">
                Exibir nescAU para meus tutores
              </p>
              <p className="text-xs text-[#6D4C41]">
                Você pode pausar temporariamente o chat da nescAU no Portal do Tutor enquanto testa internamente com sua equipe.
              </p>
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#7C4A21]">
            <input
              type="checkbox"
              checked={showTutors}
              disabled={toggling}
              onChange={(e) => handleToggleTutors(e.target.checked)}
              className="h-4 w-4 accent-[#7C4A21]"
            />
            {showTutors ? "Ativo para tutores" : "Pausado para tutores"}
          </label>
        </div>
      )}

      <div className="space-y-2.5">
        <h3 className="text-sm font-semibold text-[#3E2723]">
          Faturas da Assinatura PetFlow
        </h3>
        {invoices.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#DFD2C0] p-4 text-center text-xs text-[#6D4C41]">
            Nenhuma fatura emitida para esta unidade até o momento.
          </p>
        ) : (
          invoices.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/50 p-3.5"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#3E2723]">
                    {inv.description}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      inv.status === "PAID"
                        ? "bg-emerald-100 text-emerald-800"
                        : inv.status === "CANCELLED"
                          ? "bg-stone-200 text-stone-700"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {inv.status === "PAID"
                      ? "Pago"
                      : inv.status === "CANCELLED"
                        ? "Cancelada"
                        : "Em aberto"}
                  </span>
                  {inv.paymentProofStatus === "PENDING_REVIEW" && (
                    <span className="rounded-full bg-[#7C4A21] px-2 py-0.5 text-[11px] font-semibold text-white">
                      Comprovante em análise
                    </span>
                  )}
                  {inv.paymentProofStatus === "REJECTED" && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                      Comprovante recusado
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6D4C41]">
                  Vencimento: {formatDateBR(inv.dueDate)} •{" "}
                  <strong className="text-[#3E2723]">
                    {formatBRL(inv.amount)}
                  </strong>
                </p>
                {inv.adminNote && inv.paymentProofStatus === "REJECTED" && (
                  <p className="mt-1 text-xs text-red-700">
                    Motivo: {inv.adminNote}
                  </p>
                )}
              </div>

              {inv.status !== "PAID" && inv.status !== "CANCELLED" && (
                <div className="flex flex-wrap items-center gap-2">
                  {inv.pixCode && (
                    <button
                      type="button"
                      onClick={() => setPixModalInvoice(inv)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Pagar via Pix
                    </button>
                  )}

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#7C4A21] bg-white px-3 py-1.5 text-xs font-semibold text-[#7C4A21] hover:bg-[#FAF6F0]">
                    <Paperclip className="h-3.5 w-3.5" />
                    {uploadingId === inv.id
                      ? "Enviando..."
                      : "Anexar Comprovante"}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      className="hidden"
                      disabled={uploadingId === inv.id}
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        e.target.value = "";
                        void handleProofUpload(inv.id, f);
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {pixModalInvoice && pixModalInvoice.pixCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#E6D9C8] bg-white p-6 text-center shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#3E2723]">
                Pagar Assinatura PetFlow
              </h3>
              <button
                type="button"
                onClick={() => setPixModalInvoice(null)}
                className="text-[#6D4C41]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-[#6D4C41]">{pixModalInvoice.description}</p>
            <p className="text-lg font-bold text-[#7C4A21]">
              {formatBRL(pixModalInvoice.amount)}
            </p>
            {pixQrUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pixQrUrl}
                alt="QR Code Pix PetFlow"
                className="mx-auto h-52 w-52 rounded-xl border border-[#E6D9C8]"
              />
            )}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(pixModalInvoice.pixCode ?? "");
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#653B19]"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copiado!" : "Copiar Pix Copia e Cola"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
