"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeDollarSign,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  Loader2,
  Mail,
  Plus,
  QrCode,
  Receipt,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { formatDateBR } from "@/lib/date";
import {
  NESCAU_PRESETS,
  type NescauPresetKey,
} from "@/lib/nescau-features";

interface PlatformSettingsDTO {
  id: string;
  companyName: string;
  pixKey: string | null;
  pixKeyType: string | null;
  pixRecipientName: string | null;
  pixCity: string | null;
  defaultDueDay: number;
  billingEmail: string | null;
  notes: string | null;
}

interface TenantBillingDTO {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  isBillable: boolean;
  planName: string;
  monthlyFee: number;
  billingDueDay: number;
  billingStatus: string;
  billingNotes: string | null;
  nescauEnabledForTutors: boolean;
  nescauEnabledForStaff: boolean;
  nescauPausedForTutorsByTenant: boolean;
  nescauBasicFaqEnabled: boolean;
  nescauOperationsEnabled: boolean;
  nescauFinancialEnabled: boolean;
  nescauProactiveEnabled: boolean;
  nescauMarketRadarEnabled: boolean;
}

interface SaasInvoiceDTO {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  referenceMonth: string;
  description: string;
  amount: number;
  dueDate: string;
  status: string;
  paidAt: string | null;
  paymentMethod: string | null;
  hasPaymentProof: boolean;
  paymentProofUploadedAt: string | null;
  paymentProofStatus: string;
  adminNote: string | null;
  pixCode: string | null;
}

interface SaasExpenseDTO {
  id: string;
  category: string;
  description: string;
  amount: number;
  referenceMonth: string;
  expenseDate: string;
  status: string;
}

interface OverviewPayload {
  month: string;
  kpis: {
    mrrAtivo: number;
    recebidoMes: number;
    emAbertoMes: number;
    pendingProofsCount: number;
    despesasMes: number;
    resultadoLiquido: number;
  };
  settings: PlatformSettingsDTO;
  tenants: TenantBillingDTO[];
  invoices: SaasInvoiceDTO[];
  expenses: SaasExpenseDTO[];
}

interface GenerateCandidate {
  tenantId: string;
  tenantName: string;
  planName: string;
  amount: number;
  dueDateStr: string;
  description: string;
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatBRL(v: number) {
  return brl.format(Number.isFinite(v) ? v : 0);
}

const EXPENSE_CATEGORIES = [
  { value: "INFRA", label: "Infraestrutura (Vercel / Neon)" },
  { value: "DOMAIN", label: "Domínio / DNS" },
  { value: "TOOLS", label: "APIs / Ferramentas" },
  { value: "TAXES", label: "Impostos / Contabilidade" },
  { value: "MARKETING", label: "Marketing / Comercial" },
  { value: "OTHER", label: "Outros" },
] as const;

const BILLING_STATUS_LABELS: Record<string, string> = {
  TRIAL: "Trial / Teste",
  ACTIVE: "Ativo (Em dia)",
  OVERDUE: "Em atraso",
  EXEMPT: "Demo / Isento",
  PAUSED: "Pausado",
};

export function SaasFinanceClient({
  userName,
  initialMonth,
}: {
  userName: string;
  initialMonth: string;
}) {
  const [month, setMonth] = useState(initialMonth);
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Pix Settings form
  const [companyName, setCompanyName] = useState("PetFlow");
  const [pixKeyType, setPixKeyType] = useState("CNPJ");
  const [pixKey, setPixKey] = useState("");
  const [pixRecipientName, setPixRecipientName] = useState("");
  const [pixCity, setPixCity] = useState("SAO PAULO");
  const [defaultDueDay, setDefaultDueDay] = useState("10");
  const [billingEmail, setBillingEmail] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Tenant Plan & nescAU modal
  const [editingTenant, setEditingTenant] = useState<TenantBillingDTO | null>(null);
  const [tBillable, setTBillable] = useState(true);
  const [tPlanName, setTPlanName] = useState("PetFlow Pro");
  const [tMonthlyFee, setTMonthlyFee] = useState("0");
  const [tDueDay, setTDueDay] = useState("10");
  const [tBillingStatus, setTBillingStatus] = useState("ACTIVE");
  const [tBillingNotes, setTBillingNotes] = useState("");
  const [tNescauTutors, setTNescauTutors] = useState(true);
  const [tNescauStaff, setTNescauStaff] = useState(true);
  const [tNescauFaq, setTNescauFaq] = useState(true);
  const [tNescauOps, setTNescauOps] = useState(true);
  const [tNescauFin, setTNescauFin] = useState(true);
  const [tNescauProactive, setTNescauProactive] = useState(true);
  const [tNescauRadar, setTNescauRadar] = useState(true);

  // Generate monthly preview modal
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [candidates, setCandidates] = useState<GenerateCandidate[]>([]);

  // Ad-hoc invoice modal
  const [newInvoiceOpen, setNewInvoiceOpen] = useState(false);
  const [invTenantId, setInvTenantId] = useState("");
  const [invDesc, setInvDesc] = useState("");
  const [invAmount, setInvAmount] = useState("");
  const [invDueDate, setInvDueDate] = useState(`${initialMonth}-10`);

  // Pix QR Modal
  const [pixModalInvoice, setPixModalInvoice] = useState<SaasInvoiceDTO | null>(null);
  const [pixQrDataUrl, setPixQrDataUrl] = useState<string | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);

  // Proof Modal
  const [proofModal, setProofModal] = useState<{
    invoice: SaasInvoiceDTO;
    url: string;
  } | null>(null);

  // Expense form
  const [expCategory, setExpCategory] = useState("INFRA");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(`${initialMonth}-10`);

  const loadOverview = useCallback(async (targetMonth: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/super-admin/billing/overview?month=${encodeURIComponent(targetMonth)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        setFeedback({ type: "error", text: "Erro ao carregar financeiro SaaS." });
        return;
      }
      const json = (await res.json()) as OverviewPayload;
      setData(json);
      setCompanyName(json.settings.companyName || "PetFlow");
      setPixKeyType(json.settings.pixKeyType || "CNPJ");
      setPixKey(json.settings.pixKey || "");
      setPixRecipientName(json.settings.pixRecipientName || "");
      setPixCity(json.settings.pixCity || "SAO PAULO");
      setDefaultDueDay(String(json.settings.defaultDueDay || 10));
      setBillingEmail(json.settings.billingEmail || "");
      if (json.tenants.length > 0 && !invTenantId) {
        const billable = json.tenants.find((t) => t.isBillable) ?? json.tenants[0];
        setInvTenantId(billable.id);
      }
    } finally {
      setLoading(false);
    }
  }, [invTenantId]);

  useEffect(() => {
    void loadOverview(month);
  }, [month, loadOverview]);

  useEffect(() => {
    if (!pixModalInvoice?.pixCode) {
      setPixQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(pixModalInvoice.pixCode, {
      width: 240,
      margin: 1,
      color: { dark: "#3E2723", light: "#FFFFFF" },
    })
      .then(setPixQrDataUrl)
      .catch(() => setPixQrDataUrl(null));
  }, [pixModalInvoice]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/billing/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          pixKeyType,
          pixKey,
          pixRecipientName,
          pixCity,
          defaultDueDay: Number(defaultDueDay),
          billingEmail,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Erro ao salvar Pix." });
      } else {
        setFeedback({ type: "success", text: "Configurações Pix PetFlow salvas!" });
        setSettingsOpen(false);
        await loadOverview(month);
      }
    } finally {
      setBusy(false);
    }
  }

  function openTenantModal(t: TenantBillingDTO) {
    setEditingTenant(t);
    setTBillable(t.isBillable);
    setTPlanName(t.planName);
    setTMonthlyFee(String(t.monthlyFee));
    setTDueDay(String(t.billingDueDay));
    setTBillingStatus(t.billingStatus);
    setTBillingNotes(t.billingNotes ?? "");
    setTNescauTutors(t.nescauEnabledForTutors);
    setTNescauStaff(t.nescauEnabledForStaff);
    setTNescauFaq(t.nescauBasicFaqEnabled);
    setTNescauOps(t.nescauOperationsEnabled);
    setTNescauFin(t.nescauFinancialEnabled);
    setTNescauProactive(t.nescauProactiveEnabled);
    setTNescauRadar(t.nescauMarketRadarEnabled);
  }

  function applyPreset(key: NescauPresetKey) {
    const f = NESCAU_PRESETS[key].flags;
    setTNescauTutors(f.nescauEnabledForTutors);
    setTNescauStaff(f.nescauEnabledForStaff);
    setTNescauFaq(f.nescauBasicFaqEnabled);
    setTNescauOps(f.nescauOperationsEnabled);
    setTNescauFin(f.nescauFinancialEnabled);
    setTNescauProactive(f.nescauProactiveEnabled);
    setTNescauRadar(f.nescauMarketRadarEnabled);
  }

  async function handleSaveTenantModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTenant) return;
    setBusy(true);
    setFeedback(null);
    try {
      const [resBill, resNescau] = await Promise.all([
        fetch(`/api/super-admin/tenants/${editingTenant.id}/billing`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isBillable: tBillable,
            planName: tPlanName,
            monthlyFee: Number(tMonthlyFee),
            billingDueDay: Number(tDueDay),
            billingStatus: tBillable ? tBillingStatus : "EXEMPT",
            billingNotes: tBillingNotes,
          }),
        }),
        fetch(`/api/super-admin/tenants/${editingTenant.id}/nescau-features`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nescauEnabledForTutors: tNescauTutors,
            nescauEnabledForStaff: tNescauStaff,
            nescauBasicFaqEnabled: tNescauFaq,
            nescauOperationsEnabled: tNescauOps,
            nescauFinancialEnabled: tNescauFin,
            nescauProactiveEnabled: tNescauProactive,
            nescauMarketRadarEnabled: tNescauRadar,
          }),
        }),
      ]);

      if (!resBill.ok || !resNescau.ok) {
        setFeedback({ type: "error", text: "Erro ao atualizar plano ou módulos nescAU." });
      } else {
        setFeedback({
          type: "success",
          text: `Plano e módulos nescAU de ${editingTenant.name} atualizados!`,
        });
        setEditingTenant(null);
        await loadOverview(month);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePreviewGenerate() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/billing/invoices/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referenceMonth: month, previewOnly: true }),
      });
      const json = (await res.json()) as {
        candidates?: GenerateCandidate[];
        error?: string;
      };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Erro no preview." });
      } else {
        setCandidates(json.candidates ?? []);
        setPreviewModalOpen(true);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmGenerate() {
    setBusy(true);
    try {
      const res = await fetch("/api/super-admin/billing/invoices/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referenceMonth: month, previewOnly: false }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Erro ao gerar cobranças." });
      } else {
        setFeedback({ type: "success", text: json.message ?? "Cobranças geradas." });
        setPreviewModalOpen(false);
        await loadOverview(month);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateAdHocInvoice(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/billing/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: invTenantId,
          referenceMonth: month,
          description: invDesc,
          amount: Number(invAmount),
          dueDate: invDueDate,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Erro ao criar cobrança." });
      } else {
        setFeedback({ type: "success", text: "Cobrança avulsa criada." });
        setNewInvoiceOpen(false);
        setInvDesc("");
        setInvAmount("");
        await loadOverview(month);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleInvoiceAction(
    invoiceId: string,
    action: "APPROVE_PROOF" | "REJECT_PROOF" | "MARK_PAID" | "CANCEL" | "SEND_EMAIL"
  ) {
    let adminNote: string | undefined;
    if (action === "REJECT_PROOF") {
      const reason = window.prompt("Motivo da recusa do comprovante:");
      if (!reason?.trim()) return;
      adminNote = reason.trim();
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/super-admin/billing/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, adminNote }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Erro na ação da fatura." });
      } else {
        setFeedback({ type: "success", text: json.message ?? "Fatura atualizada." });
        await loadOverview(month);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenProof(inv: SaasInvoiceDTO) {
    setBusy(true);
    try {
      const res = await fetch(`/api/super-admin/billing/invoices/${inv.id}/proof`, {
        cache: "no-store",
      });
      const json = (await res.json()) as { paymentProofUrl?: string; error?: string };
      if (!res.ok || !json.paymentProofUrl) {
        setFeedback({
          type: "error",
          text: json.error ?? "Comprovante não disponível.",
        });
      } else {
        setProofModal({ invoice: inv, url: json.paymentProofUrl });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateExpense(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/billing/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: expCategory,
          description: expDesc,
          amount: Number(expAmount),
          referenceMonth: month,
          expenseDate: expDate,
          status: "PAID",
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Erro ao lançar despesa." });
      } else {
        setFeedback({ type: "success", text: "Despesa SaaS registrada." });
        setExpDesc("");
        setExpAmount("");
        await loadOverview(month);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteExpense(id: string) {
    setBusy(true);
    try {
      await fetch(`/api/super-admin/billing/expenses/${id}`, { method: "DELETE" });
      await loadOverview(month);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3E2723]">
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
            >
              <ArrowLeft className="h-4 w-4 text-[#7C4A21]" />
              Voltar
            </Link>
            <div>
              <h1 className="text-lg font-semibold text-[#3E2723]">
                Financeiro &amp; Planos PetFlow (SaaS)
              </h1>
              <p className="text-xs text-[#6D4C41]">
                Super-Admin ({userName}) • Faturamento Pix, despesas SaaS e módulos nescAU
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/super-admin/comercial"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#7C4A21] bg-white px-3 py-2 text-xs font-semibold text-[#7C4A21] hover:bg-[#FAF6F0]"
            >
              Propostas &amp; Contratos SaaS
            </Link>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
            />
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#7C4A21] bg-white px-3.5 py-2 text-sm font-semibold text-[#7C4A21] hover:bg-[#FAF6F0]"
            >
              <QrCode className="h-4 w-4" />
              Configurar Meu Pix (PetFlow)
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-6 lg:px-8">
        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Configuracao Pix PetFlow */}
        {settingsOpen && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#3E2723]">
                Dados de Recebimento Pix — PetFlow SaaS
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="text-[#6D4C41] hover:text-[#3E2723]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Nome da Empresa
                </label>
                <input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Tipo de Chave Pix
                </label>
                <select
                  value={pixKeyType}
                  onChange={(e) => setPixKeyType(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                >
                  <option value="CNPJ">CNPJ</option>
                  <option value="CPF">CPF</option>
                  <option value="EMAIL">E-mail</option>
                  <option value="PHONE">Telefone</option>
                  <option value="RANDOM">Chave Aleatória</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Chave Pix
                </label>
                <input
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="Ex: 00.000.000/0001-00"
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Favorecido (até 25 chars)
                </label>
                <input
                  value={pixRecipientName}
                  onChange={(e) => setPixRecipientName(e.target.value)}
                  placeholder="PETFLOW TECNOLOGIA"
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Cidade Pix
                </label>
                <input
                  value={pixCity}
                  onChange={(e) => setPixCity(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Dia Vencimento Padrão
                </label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={defaultDueDay}
                  onChange={(e) => setDefaultDueDay(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  E-mail Financeiro
                </label>
                <input
                  type="email"
                  value={billingEmail}
                  onChange={(e) => setBillingEmail(e.target.value)}
                  placeholder="financeiro@petflow.com.br"
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                Salvar Configurações Pix
              </button>
            </div>
          </form>
        )}

        {loading || !data ? (
          <div className="flex items-center justify-center rounded-2xl border border-[#E6D9C8] bg-white p-12">
            <Loader2 className="h-6 w-6 animate-spin text-[#7C4A21]" />
          </div>
        ) : (
          <>
            {/* KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#6D4C41]">
                  <span>MRR Ativo (Faturáveis)</span>
                  <TrendingUp className="h-4 w-4 text-[#7C4A21]" />
                </div>
                <p className="mt-2 text-xl font-bold text-[#3E2723]">
                  {formatBRL(data.kpis.mrrAtivo)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#6D4C41]">
                  <span>Recebido ({data.month})</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-xl font-bold text-emerald-700">
                  {formatBRL(data.kpis.recebidoMes)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#6D4C41]">
                  <span>Em Aberto / Atrasado</span>
                  <Wallet className="h-4 w-4 text-amber-600" />
                </div>
                <p className="mt-2 text-xl font-bold text-amber-700">
                  {formatBRL(data.kpis.emAbertoMes)}
                </p>
                {data.kpis.pendingProofsCount > 0 && (
                  <p className="mt-1 text-xs font-semibold text-[#7C4A21]">
                    {data.kpis.pendingProofsCount} comprovante(s) para conferir
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#6D4C41]">
                  <span>Despesas PetFlow</span>
                  <TrendingDown className="h-4 w-4 text-red-600" />
                </div>
                <p className="mt-2 text-xl font-bold text-red-700">
                  {formatBRL(data.kpis.despesasMes)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#6D4C41]">
                  <span>Resultado Líquido</span>
                  <BadgeDollarSign className="h-4 w-4 text-[#7C4A21]" />
                </div>
                <p
                  className={`mt-2 text-xl font-bold ${
                    data.kpis.resultadoLiquido >= 0
                      ? "text-emerald-700"
                      : "text-red-700"
                  }`}
                >
                  {formatBRL(data.kpis.resultadoLiquido)}
                </p>
              </div>
            </div>

            {/* Creches: Planos & Modulos nescAU */}
            <section className="rounded-2xl border border-[#E6D9C8] bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#3E2723]">
                    Creches — Planos Comerciais &amp; Níveis da nescAU
                  </h2>
                  <p className="text-xs text-[#6D4C41]">
                    Defina quais creches são faturáveis e quais módulos da assistente nescAU estão liberados no plano.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {data.tenants.map((t) => {
                  const activeLevels = [
                    t.nescauEnabledForTutors ? "Tutores" : null,
                    t.nescauEnabledForStaff ? "Equipe" : null,
                    t.nescauBasicFaqEnabled ? "FAQ" : null,
                    t.nescauOperationsEnabled ? "Operacional" : null,
                    t.nescauFinancialEnabled ? "Financeiro" : null,
                    t.nescauProactiveEnabled ? "Proativa 8h" : null,
                    t.nescauMarketRadarEnabled ? "Radar Google" : null,
                  ].filter(Boolean) as string[];

                  return (
                    <div
                      key={t.id}
                      className="flex flex-col justify-between rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/60 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-[#3E2723]">{t.name}</h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                t.isBillable
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {t.isBillable ? "Faturável" : "Demo / Isenta"}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#6D4C41]">
                            {t.planName} • {formatBRL(t.monthlyFee)}/mês • Venc. dia{" "}
                            {t.billingDueDay} •{" "}
                            {BILLING_STATUS_LABELS[t.billingStatus] ?? t.billingStatus}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => openTenantModal(t)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#7C4A21] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#7C4A21] hover:bg-[#FAF6F0]"
                        >
                          <Settings2 className="h-3.5 w-3.5" />
                          Configurar Plano &amp; nescAU
                        </button>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {activeLevels.length === 0 ? (
                          <span className="rounded-md bg-stone-200 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                            nescAU Desativada
                          </span>
                        ) : (
                          activeLevels.map((lvl) => (
                            <span
                              key={lvl}
                              className="rounded-md bg-[#EFE6DA] px-2 py-0.5 text-[11px] font-medium text-[#7C4A21]"
                            >
                              {lvl}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Cobranças SaaS */}
            <section className="rounded-2xl border border-[#E6D9C8] bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#3E2723]">
                    Cobranças PetFlow ({data.month})
                  </h2>
                  <p className="text-xs text-[#6D4C41]">
                    Gere faturas mensais das creches faturáveis, acompanhe comprovantes Pix e dê baixa.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handlePreviewGenerate}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-60"
                  >
                    <Receipt className="h-4 w-4" />
                    Gerar Cobranças do Mês
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewInvoiceOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#7C4A21] bg-white px-3.5 py-2 text-xs font-semibold text-[#7C4A21] hover:bg-[#FAF6F0]"
                  >
                    <Plus className="h-4 w-4" />
                    Nova Cobrança Avulsa
                  </button>
                </div>
              </div>

              {data.invoices.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#DFD2C0] p-6 text-center text-sm text-[#6D4C41]">
                  Nenhuma cobrança registrada para {data.month}.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/50 p-3.5"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#3E2723]">
                            {inv.tenantName}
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
                                : "Pendente"}
                          </span>
                          {inv.paymentProofStatus === "PENDING_REVIEW" && (
                            <span className="rounded-full bg-[#7C4A21] px-2 py-0.5 text-[11px] font-semibold text-white">
                              Comprovante em Análise
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6D4C41]">
                          {inv.description} • Venc.: {formatDateBR(inv.dueDate)} •{" "}
                          <strong className="text-[#3E2723]">
                            {formatBRL(inv.amount)}
                          </strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {inv.pixCode && inv.status !== "CANCELLED" && (
                          <button
                            type="button"
                            onClick={() => setPixModalInvoice(inv)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-[#FAF6F0]"
                          >
                            <QrCode className="h-3.5 w-3.5 text-[#7C4A21]" />
                            Ver Pix
                          </button>
                        )}
                        {inv.hasPaymentProof && (
                          <button
                            type="button"
                            onClick={() => handleOpenProof(inv)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-[#FAF6F0]"
                          >
                            <FileCheck2 className="h-3.5 w-3.5 text-[#7C4A21]" />
                            Ver Comprovante
                          </button>
                        )}
                        {inv.paymentProofStatus === "PENDING_REVIEW" && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleInvoiceAction(inv.id, "APPROVE_PROOF")
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Confirmar Pagamento
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleInvoiceAction(inv.id, "REJECT_PROOF")
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Recusar
                            </button>
                          </>
                        )}
                        {inv.status !== "PAID" && inv.status !== "CANCELLED" && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleInvoiceAction(inv.id, "MARK_PAID")}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-600 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                            >
                              Baixa Manual
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleInvoiceAction(inv.id, "SEND_EMAIL")}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-[#FAF6F0]"
                            >
                              <Mail className="h-3.5 w-3.5 text-[#7C4A21]" />
                              E-mail
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Despesas SaaS */}
            <section className="rounded-2xl border border-[#E6D9C8] bg-white p-5">
              <h2 className="mb-3 text-base font-semibold text-[#3E2723]">
                Despesas do SaaS PetFlow ({data.month})
              </h2>
              <form
                onSubmit={handleCreateExpense}
                className="mb-4 grid gap-3 sm:grid-cols-5"
              >
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="Descrição (ex: Vercel Pro)"
                  required
                  className="rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  type="number"
                  step="0.01"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="Valor R$"
                  required
                  className="rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-[#7C4A21] px-3 py-2 text-sm font-semibold text-white hover:bg-[#653B19]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </form>

              {data.expenses.length === 0 ? (
                <p className="text-xs text-[#6D4C41]">
                  Nenhuma despesa lançada neste mês.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.expenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/50 px-3.5 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-semibold text-[#3E2723]">
                          {exp.description}
                        </span>{" "}
                        <span className="text-xs text-[#6D4C41]">
                          ({exp.category} • {formatDateBR(exp.expenseDate)})
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-red-700">
                          {formatBRL(exp.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp.id)}
                          className="cursor-pointer text-[#6D4C41] hover:text-red-700"
                          title="Excluir despesa"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Modal Configurar Plano & Modulos nescAU */}
      {editingTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSaveTenantModal}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#3E2723]">
                Plano &amp; Módulos nescAU — {editingTenant.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="text-[#6D4C41] hover:text-[#3E2723]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-3 text-sm font-medium sm:col-span-2">
                <input
                  type="checkbox"
                  checked={tBillable}
                  onChange={(e) => setTBillable(e.target.checked)}
                />
                Creche Faturável (desmarque para Demo / Homologação / Isenta)
              </label>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Nome do Plano
                </label>
                <input
                  value={tPlanName}
                  onChange={(e) => setTPlanName(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Mensalidade (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={tMonthlyFee}
                  onChange={(e) => setTMonthlyFee(e.target.value)}
                  disabled={!tBillable}
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm disabled:bg-stone-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Dia Vencimento
                </label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={tDueDay}
                  onChange={(e) => setTDueDay(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Status Comercial
                </label>
                <select
                  value={tBillable ? tBillingStatus : "EXEMPT"}
                  onChange={(e) => setTBillingStatus(e.target.value)}
                  disabled={!tBillable}
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm disabled:bg-stone-100"
                >
                  <option value="TRIAL">Trial / Teste</option>
                  <option value="ACTIVE">Ativo (Em dia)</option>
                  <option value="OVERDUE">Em atraso</option>
                  <option value="PAUSED">Pausado</option>
                  <option value="EXEMPT">Isento</option>
                </select>
              </div>
            </div>

            <div className="border-t border-[#E6D9C8] pt-4 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#7C4A21]" />
                <h4 className="text-sm font-semibold text-[#3E2723]">
                  Presets Rápidos da nescAU
                </h4>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(Object.keys(NESCAU_PRESETS) as NescauPresetKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyPreset(key)}
                    className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-left text-xs font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                  >
                    {NESCAU_PRESETS[key].label}
                  </button>
                ))}
              </div>

              <div className="grid gap-2 pt-2 text-sm">
                <label className="flex items-center justify-between rounded-xl border border-[#E6D9C8] px-3 py-2">
                  <span>Liberar widget para Tutores</span>
                  <input
                    type="checkbox"
                    checked={tNescauTutors}
                    onChange={(e) => setTNescauTutors(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-[#E6D9C8] px-3 py-2">
                  <span>Liberar widget para Equipe Interna</span>
                  <input
                    type="checkbox"
                    checked={tNescauStaff}
                    onChange={(e) => setTNescauStaff(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-[#E6D9C8] px-3 py-2">
                  <span>Nível 1: Dúvidas internas / FAQ / Preços / Curiosidades</span>
                  <input
                    type="checkbox"
                    checked={tNescauFaq}
                    onChange={(e) => setTNescauFaq(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-[#E6D9C8] px-3 py-2">
                  <span>Nível 2: Análise Operacional (fluxo, picos, feriados)</span>
                  <input
                    type="checkbox"
                    checked={tNescauOps}
                    onChange={(e) => setTNescauOps(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-[#E6D9C8] px-3 py-2">
                  <span>Nível 3: Análise Financeira Executiva</span>
                  <input
                    type="checkbox"
                    checked={tNescauFin}
                    onChange={(e) => setTNescauFin(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-[#E6D9C8] px-3 py-2">
                  <span>Nível 4: Central Proativa Diária às 8h</span>
                  <input
                    type="checkbox"
                    checked={tNescauProactive}
                    onChange={(e) => setTNescauProactive(e.target.checked)}
                  />
                </label>
                <label className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2">
                  <div>
                    <span>Nível 4b: Radar de Mercado (Google Search)</span>
                    <p className="flex items-center gap-1 text-[11px] text-amber-800">
                      <AlertTriangle className="h-3 w-3" />
                      Consome cota de pesquisa web
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={tNescauRadar}
                    onChange={(e) => setTNescauRadar(e.target.checked)}
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="rounded-xl border border-[#DFD2C0] px-4 py-2 text-sm font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white hover:bg-[#653B19]"
              >
                <Save className="h-4 w-4" />
                Salvar Alterações
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Preview Geracao Mensal */}
      {previewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-[#3E2723]">
              Gerar Cobranças de {month}
            </h3>
            {candidates.length === 0 ? (
              <p className="text-sm text-[#6D4C41]">
                Todas as creches faturáveis já possuem cobrança gerada para {month}.
              </p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {candidates.map((c) => (
                  <div
                    key={c.tenantId}
                    className="flex items-center justify-between rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-semibold">{c.tenantName}</p>
                      <p className="text-xs text-[#6D4C41]">
                        {c.description} • Venc. {c.dueDateStr}
                      </p>
                    </div>
                    <span className="font-bold text-[#7C4A21]">
                      {formatBRL(c.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="rounded-xl border border-[#DFD2C0] px-4 py-2 text-sm"
              >
                Fechar
              </button>
              {candidates.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmGenerate}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white hover:bg-[#653B19]"
                >
                  Confirmar Geração ({candidates.length})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Nova Cobranca Avulsa */}
      {newInvoiceOpen && data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleCreateAdHocInvoice}
            className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-semibold text-[#3E2723]">
              Nova Cobrança Avulsa
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                Creche
              </label>
              <select
                value={invTenantId}
                onChange={(e) => setInvTenantId(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
              >
                {data.tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                Descrição
              </label>
              <input
                value={invDesc}
                onChange={(e) => setInvDesc(e.target.value)}
                placeholder="Ex: Setup inicial / Implantação"
                required
                className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={invAmount}
                  onChange={(e) => setInvAmount(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                  Vencimento
                </label>
                <input
                  type="date"
                  value={invDueDate}
                  onChange={(e) => setInvDueDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#DFD2C0] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewInvoiceOpen(false)}
                className="rounded-xl border border-[#DFD2C0] px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white hover:bg-[#653B19]"
              >
                Criar Cobrança
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal QR Code Pix */}
      {pixModalInvoice && pixModalInvoice.pixCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#E6D9C8] bg-white p-6 text-center shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-[#3E2723]">
              Pix PetFlow — {pixModalInvoice.tenantName}
            </h3>
            <p className="text-sm font-bold text-[#7C4A21]">
              {formatBRL(pixModalInvoice.amount)}
            </p>
            {pixQrDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pixQrDataUrl}
                alt="QR Code Pix"
                className="mx-auto h-52 w-52 rounded-xl border border-[#E6D9C8]"
              />
            )}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(pixModalInvoice.pixCode ?? "");
                setCopiedPix(true);
                setTimeout(() => setCopiedPix(false), 2000);
              }}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#653B19]"
            >
              {copiedPix ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedPix ? "Copiado!" : "Copiar Pix Copia e Cola"}
            </button>
            <button
              type="button"
              onClick={() => setPixModalInvoice(null)}
              className="w-full rounded-xl border border-[#DFD2C0] px-4 py-2 text-sm"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Modal Comprovante */}
      {proofModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#3E2723]">
                Comprovante — {proofModal.invoice.tenantName}
              </h3>
              <button
                type="button"
                onClick={() => setProofModal(null)}
                className="text-[#6D4C41]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {proofModal.url.startsWith("data:application/pdf") ? (
              <iframe
                src={proofModal.url}
                className="h-96 w-full rounded-xl border border-[#E6D9C8]"
                title="Comprovante PDF"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={proofModal.url}
                alt="Comprovante"
                className="mx-auto max-h-96 rounded-xl border border-[#E6D9C8] object-contain"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
