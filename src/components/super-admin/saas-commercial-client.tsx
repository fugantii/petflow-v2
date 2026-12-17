"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Check,
  Copy,
  FileSignature,
  FileText,
  Mail,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Settings2,
  X,
  XCircle,
} from "lucide-react";

interface LegalSettings {
  legalName: string | null;
  documentNumber: string | null;
  address: string | null;
  forumCity: string | null;
  dpoEmail: string | null;
  billingEmail: string | null;
  defaultSetupFee: number;
  defaultTrialDays: number;
  defaultReadjustmentIndex: string | null;
  incidentNoticeHours: number;
}

interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  planName: string;
  monthlyFee: number;
  billingDueDay: number;
  nescauBasicFaqEnabled: boolean;
  nescauOperationsEnabled: boolean;
  nescauFinancialEnabled: boolean;
  nescauProactiveEnabled: boolean;
  nescauMarketRadarEnabled: boolean;
}

interface CommercialDocSummary {
  id: string;
  tenantId: string | null;
  type: "PROPOSAL" | "SAAS_CONTRACT" | string;
  status: string;
  version: string;
  title: string;
  recipientCompanyName: string;
  recipientCnpj: string | null;
  recipientContactName: string;
  recipientEmail: string;
  recipientPhone: string | null;
  planName: string;
  monthlyFee: number;
  setupFee: number;
  trialDays: number;
  billingDueDay: number;
  includedModulesJson: Record<string, boolean> | null;
  customNotes: string | null;
  contentSha256: string;
  expiresAt: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  acceptedByRole: string | null;
  acceptedByDocumentMasked: string | null;
  createdAt: string;
}

const DEFAULT_MODULES: Record<string, boolean> = {
  daycare: true,
  hotel: true,
  contracts: true,
  replacements: true,
  finance: true,
  tutorPortal: true,
  nescauBasicFaq: true,
  nescauOperations: true,
  nescauFinancial: true,
  nescauProactive: false,
  nescauMarketRadar: false,
};

const MODULE_LABELS: Array<[string, string]> = [
  ["daycare", "Creche & Diário Digital"],
  ["hotel", "Hotel 24h + Hora Extra"],
  ["contracts", "Contratos & Aditivos"],
  ["replacements", "Faltas & Reposição"],
  ["finance", "Financeiro & Pix Exato"],
  ["tutorPortal", "Portal do Tutor & Co-tutores"],
  ["nescauBasicFaq", "nescAU Essencial (FAQ)"],
  ["nescauOperations", "nescAU Operacional"],
  ["nescauFinancial", "nescAU Financeiro"],
  ["nescauProactive", "nescAU Central Proativa"],
  ["nescauMarketRadar", "nescAU Radar de Mercado"],
];

function formatBRL(v: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number.isFinite(v) ? v : 0);
}

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    DRAFT: { label: "Rascunho", cls: "bg-[#EFE6DA] text-[#6D4C41]" },
    SENT: { label: "Enviado", cls: "bg-blue-100 text-blue-800" },
    VIEWED: { label: "Visualizado", cls: "bg-amber-100 text-amber-800" },
    ACCEPTED: { label: "Aceito", cls: "bg-emerald-100 text-emerald-800" },
    EXPIRED: { label: "Expirado", cls: "bg-stone-200 text-stone-700" },
    CANCELLED: { label: "Cancelado", cls: "bg-red-100 text-red-800" },
  };
  const item = map[status] ?? {
    label: status,
    cls: "bg-[#EFE6DA] text-[#3E2723]",
  };
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${item.cls}`}
    >
      {item.label}
    </span>
  );
}

export function SaasCommercialClient({ userName }: { userName: string }) {
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [documents, setDocuments] = useState<CommercialDocSummary[]>([]);
  const [settings, setSettings] = useState<LegalSettings>({
    legalName: "",
    documentNumber: "",
    address: "",
    forumCity: "São Paulo/SP",
    dpoEmail: "",
    billingEmail: "",
    defaultSetupFee: 0,
    defaultTrialDays: 14,
    defaultReadjustmentIndex: "IPCA",
    incidentNoticeHours: 48,
  });
  const [showSettings, setShowSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // One-time generated link banner
  const [generatedLink, setGeneratedLink] = useState<{
    url: string;
    title: string;
    phone: string | null;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [docType, setDocType] = useState<"PROPOSAL" | "SAAS_CONTRACT">(
    "PROPOSAL"
  );
  const [selectedTenantId, setSelectedTenantId] = useState("");
  const [title, setTitle] = useState("");
  const [recipientCompanyName, setRecipientCompanyName] = useState("");
  const [recipientCnpj, setRecipientCnpj] = useState("");
  const [recipientContactName, setRecipientContactName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [planName, setPlanName] = useState("PetFlow Pro");
  const [monthlyFee, setMonthlyFee] = useState("299");
  const [setupFee, setSetupFee] = useState("0");
  const [trialDays, setTrialDays] = useState("14");
  const [billingDueDay, setBillingDueDay] = useState("10");
  const [expiresInDays, setExpiresInDays] = useState("15");
  const [customNotes, setCustomNotes] = useState("");
  const [modules, setModules] = useState<Record<string, boolean>>({
    ...DEFAULT_MODULES,
  });
  const [creating, setCreating] = useState(false);

  // Preview modal
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    html: string;
  } | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/super-admin/commercial", {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok) {
        if (data.settings) {
          setSettings({
            legalName: data.settings.legalName ?? "",
            documentNumber: data.settings.documentNumber ?? "",
            address: data.settings.address ?? "",
            forumCity: data.settings.forumCity ?? "São Paulo/SP",
            dpoEmail: data.settings.dpoEmail ?? "",
            billingEmail: data.settings.billingEmail ?? "",
            defaultSetupFee: data.settings.defaultSetupFee ?? 0,
            defaultTrialDays: data.settings.defaultTrialDays ?? 14,
            defaultReadjustmentIndex:
              data.settings.defaultReadjustmentIndex ?? "IPCA",
            incidentNoticeHours: data.settings.incidentNoticeHours ?? 48,
          });
        }
        setTenants(data.tenants ?? []);
        setDocuments(data.documents ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreateModal(
    type: "PROPOSAL" | "SAAS_CONTRACT",
    fromProposal?: CommercialDocSummary
  ) {
    setDocType(type);
    setFeedback(null);
    if (fromProposal) {
      setSelectedTenantId(fromProposal.tenantId ?? "");
      setTitle(`Contrato SaaS & DPA — ${fromProposal.recipientCompanyName}`);
      setRecipientCompanyName(fromProposal.recipientCompanyName);
      setRecipientCnpj(fromProposal.recipientCnpj ?? "");
      setRecipientContactName(fromProposal.recipientContactName);
      setRecipientEmail(fromProposal.recipientEmail);
      setRecipientPhone(fromProposal.recipientPhone ?? "");
      setPlanName(fromProposal.planName);
      setMonthlyFee(String(fromProposal.monthlyFee));
      setSetupFee(String(fromProposal.setupFee));
      setTrialDays(String(fromProposal.trialDays));
      setBillingDueDay(String(fromProposal.billingDueDay));
      setExpiresInDays("30");
      setCustomNotes(fromProposal.customNotes ?? "");
      setModules({
        ...DEFAULT_MODULES,
        ...(fromProposal.includedModulesJson ?? {}),
      });
    } else {
      setSelectedTenantId("");
      setTitle(
        type === "PROPOSAL"
          ? "Proposta Comercial PetFlow SaaS"
          : "Contrato SaaS & Anexo LGPD (DPA)"
      );
      setRecipientCompanyName("");
      setRecipientCnpj("");
      setRecipientContactName("");
      setRecipientEmail("");
      setRecipientPhone("");
      setPlanName("PetFlow Pro");
      setMonthlyFee("299");
      setSetupFee(String(settings.defaultSetupFee ?? 0));
      setTrialDays(String(settings.defaultTrialDays ?? 14));
      setBillingDueDay("10");
      setExpiresInDays(type === "PROPOSAL" ? "15" : "30");
      setCustomNotes("");
      setModules({ ...DEFAULT_MODULES });
    }
    setCreateOpen(true);
  }

  function handleSelectTenant(tenantId: string) {
    setSelectedTenantId(tenantId);
    const t = tenants.find((item) => item.id === tenantId);
    if (!t) return;
    setRecipientCompanyName(t.name);
    setPlanName(t.planName || "PetFlow Pro");
    setMonthlyFee(String(t.monthlyFee || 0));
    setBillingDueDay(String(t.billingDueDay || 10));
    setTitle(
      docType === "PROPOSAL"
        ? `Proposta Comercial — ${t.name}`
        : `Contrato SaaS & DPA — ${t.name}`
    );
    setModules((prev) => ({
      ...prev,
      nescauBasicFaq: t.nescauBasicFaqEnabled,
      nescauOperations: t.nescauOperationsEnabled,
      nescauFinancial: t.nescauFinancialEnabled,
      nescauProactive: t.nescauProactiveEnabled,
      nescauMarketRadar: t.nescauMarketRadarEnabled,
    }));
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/commercial/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Erro ao salvar dados legais.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: data.message ?? "Dados legais atualizados.",
      });
      setShowSettings(false);
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCreateDoc(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/commercial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: selectedTenantId || null,
          type: docType,
          title,
          recipientCompanyName,
          recipientCnpj: recipientCnpj || null,
          recipientContactName,
          recipientEmail,
          recipientPhone: recipientPhone || null,
          planName,
          monthlyFee: Number(monthlyFee),
          setupFee: Number(setupFee),
          trialDays: Number(trialDays),
          billingDueDay: Number(billingDueDay),
          expiresInDays: Number(expiresInDays),
          customNotes: customNotes || null,
          includedModulesJson: modules,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Erro ao gerar documento.",
        });
        return;
      }
      setCreateOpen(false);
      setFeedback({
        type: "success",
        text: data.message ?? "Documento gerado com sucesso!",
      });
      await loadData();
    } finally {
      setCreating(false);
    }
  }

  async function handlePreview(id: string) {
    setBusyDocId(id);
    try {
      const res = await fetch(`/api/super-admin/commercial/${id}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.document) {
        setPreviewDoc({
          title: data.document.title,
          html: data.document.contentHtml,
        });
      }
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleSendOrRegenerate(doc: CommercialDocSummary) {
    setBusyDocId(doc.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/super-admin/commercial/${doc.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sendEmail: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Erro ao gerar link e enviar documento.",
        });
        return;
      }
      setGeneratedLink({
        url: data.publicUrl,
        title: doc.title,
        phone: doc.recipientPhone,
      });
      setCopiedLink(false);
      setFeedback({
        type: "success",
        text: data.emailSent
          ? "E-mail enviado e link público gerado!"
          : `Link gerado! (${data.emailError ?? "Envio de e-mail não configurado — copie o link abaixo."})`,
      });
      await loadData();
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleCancel(doc: CommercialDocSummary) {
    setBusyDocId(doc.id);
    try {
      const res = await fetch(`/api/super-admin/commercial/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CANCEL" }),
      });
      if (res.ok) {
        setFeedback({ type: "success", text: "Documento cancelado." });
        await loadData();
      }
    } finally {
      setBusyDocId(null);
    }
  }

  function handleCopyLink() {
    if (!generatedLink) return;
    void navigator.clipboard.writeText(generatedLink.url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3E2723] print:bg-white">
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF] print:hidden">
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
                Central Comercial • Propostas &amp; Contratos SaaS
              </h1>
              <p className="text-xs text-[#6D4C41]">
                Super-Admin ({userName}) • Propostas, Contratos SaaS + Anexo
                LGPD (DPA) e aceite eletrônico
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
            >
              <Settings2 className="h-4 w-4 text-[#7C4A21]" />
              Dados Legais PetFlow
            </button>
            <button
              type="button"
              onClick={() => openCreateModal("PROPOSAL")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#7C4A21] bg-white px-3.5 py-2 text-xs font-semibold text-[#7C4A21] hover:bg-[#FAF6F0]"
            >
              <Plus className="h-4 w-4" />
              Nova Proposta Comercial
            </button>
            <button
              type="button"
              onClick={() => openCreateModal("SAAS_CONTRACT")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
            >
              <FileSignature className="h-4 w-4" />
              Novo Contrato SaaS + DPA
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-6 lg:px-8 print:hidden">
        {feedback ? (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            {feedback.text}
          </div>
        ) : null}

        {generatedLink ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#7C4A21]/40 bg-[#FFF8EE] p-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase text-[#7C4A21]">
                Link Público Gerado ({generatedLink.title})
              </p>
              <p className="mt-1 truncate font-mono text-xs text-[#3E2723]">
                {generatedLink.url}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3 py-2 text-xs font-semibold text-white"
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedLink ? "Copiado!" : "Copiar Link"}
              </button>
              <a
                href={`https://wa.me/${(generatedLink.phone ?? "").replace(/\D/g, "")}?text=${encodeURIComponent(
                  `Olá! Segue o link do documento "${generatedLink.title}" da PetFlow para leitura e aceite eletrônico: ${generatedLink.url}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Enviar no WhatsApp
              </a>
              <button
                type="button"
                onClick={() => setGeneratedLink(null)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#EFE6DA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {showSettings ? (
          <form
            onSubmit={handleSaveSettings}
            className="space-y-4 rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
          >
            <div className="flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h2 className="text-sm font-bold text-[#3E2723]">
                Dados Legais &amp; Padrões Comerciais da PetFlow
              </h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="cursor-pointer text-xs text-[#6D4C41] hover:underline"
              >
                Fechar
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Razão Social / Nome Empresarial
                </label>
                <input
                  value={settings.legalName ?? ""}
                  onChange={(e) =>
                    setSettings({ ...settings, legalName: e.target.value })
                  }
                  placeholder="[PREENCHER]"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  CNPJ / CPF Comercial
                </label>
                <input
                  value={settings.documentNumber ?? ""}
                  onChange={(e) =>
                    setSettings({ ...settings, documentNumber: e.target.value })
                  }
                  placeholder="[PREENCHER]"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Endereço Completo
                </label>
                <input
                  value={settings.address ?? ""}
                  onChange={(e) =>
                    setSettings({ ...settings, address: e.target.value })
                  }
                  placeholder="[PREENCHER]"
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Cidade do Foro
                </label>
                <input
                  value={settings.forumCity ?? ""}
                  onChange={(e) =>
                    setSettings({ ...settings, forumCity: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  E-mail LGPD / DPO
                </label>
                <input
                  type="email"
                  value={settings.dpoEmail ?? ""}
                  onChange={(e) =>
                    setSettings({ ...settings, dpoEmail: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  E-mail Financeiro (Notificações)
                </label>
                <input
                  type="email"
                  value={settings.billingEmail ?? ""}
                  onChange={(e) =>
                    setSettings({ ...settings, billingEmail: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Taxa de Setup Padrão (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={settings.defaultSetupFee}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      defaultSetupFee: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Dias de Teste Padrão
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.defaultTrialDays}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      defaultTrialDays: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#6D4C41]">
                  Notificação Incidentes LGPD (horas)
                </label>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={settings.incidentNoticeHours}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      incidentNoticeHours: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-60"
              >
                {savingSettings ? "Salvando..." : "Salvar Dados Legais"}
              </button>
            </div>
          </form>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] shadow-xs">
          <div className="flex items-center justify-between border-b border-[#EFE6DA] px-5 py-3.5">
            <h2 className="text-sm font-bold text-[#3E2723]">
              Propostas e Contratos SaaS ({documents.length})
            </h2>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#7C4A21] hover:underline"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar
            </button>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-[#6D4C41]">
              Carregando documentos comerciais...
            </div>
          ) : documents.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6D4C41]">
              Nenhum documento comercial criado ainda. Clique em{" "}
              <strong>Nova Proposta Comercial</strong> ou{" "}
              <strong>Novo Contrato SaaS + DPA</strong> acima.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF6F0] text-[#6D4C41]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Tipo</th>
                    <th className="px-4 py-3 font-semibold">Creche / Lead</th>
                    <th className="px-4 py-3 font-semibold">Contato</th>
                    <th className="px-4 py-3 font-semibold">Mensalidade</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">
                      Visualização / Aceite
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6DA]">
                  {documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-[#FAF6F0]/60">
                      <td className="px-4 py-3 font-semibold">
                        {doc.type === "SAAS_CONTRACT"
                          ? "Contrato SaaS + DPA"
                          : "Proposta"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#3E2723]">
                          {doc.recipientCompanyName}
                        </div>
                        <div className="text-[11px] text-[#6D4C41]">
                          {doc.planName}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{doc.recipientContactName}</div>
                        <div className="text-[11px] text-[#6D4C41]">
                          {doc.recipientEmail}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#7C4A21]">
                        {formatBRL(doc.monthlyFee)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={doc.status} />
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[#6D4C41]">
                        {doc.acceptedAt ? (
                          <div>
                            <strong className="text-emerald-800">
                              Aceito:
                            </strong>{" "}
                            {formatDate(doc.acceptedAt)}
                            <br />
                            {doc.acceptedByName} ({doc.acceptedByDocumentMasked})
                          </div>
                        ) : doc.viewedAt ? (
                          <div>Visto: {formatDate(doc.viewedAt)}</div>
                        ) : doc.sentAt ? (
                          <div>Enviado: {formatDate(doc.sentAt)}</div>
                        ) : (
                          <div>Criado: {formatDate(doc.createdAt)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyDocId === doc.id}
                            onClick={() => void handlePreview(doc.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                          >
                            <FileText className="h-3 w-3" />
                            Visualizar / PDF
                          </button>

                          {doc.status !== "ACCEPTED" &&
                          doc.status !== "CANCELLED" ? (
                            <button
                              type="button"
                              disabled={busyDocId === doc.id}
                              onClick={() => void handleSendOrRegenerate(doc)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#7C4A21] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#653B19]"
                            >
                              <Mail className="h-3 w-3" />
                              {doc.sentAt ? "Regenerar Link" : "Enviar"}
                            </button>
                          ) : null}

                          {doc.type === "PROPOSAL" &&
                          doc.status !== "CANCELLED" ? (
                            <button
                              type="button"
                              onClick={() =>
                                openCreateModal("SAAS_CONTRACT", doc)
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              <FileSignature className="h-3 w-3" />
                              Gerar Contrato
                            </button>
                          ) : null}

                          {doc.status !== "ACCEPTED" &&
                          doc.status !== "CANCELLED" ? (
                            <button
                              type="button"
                              disabled={busyDocId === doc.id}
                              onClick={() => void handleCancel(doc)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                            >
                              <XCircle className="h-3 w-3" />
                              Cancelar
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {createOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs print:hidden">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#7C4A21]" />
                <h3 className="text-base font-bold text-[#3E2723]">
                  {docType === "PROPOSAL"
                    ? "Nova Proposta Comercial"
                    : "Novo Contrato SaaS + Anexo LGPD (DPA)"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDoc} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-[#6D4C41]">
                  Vincular a uma creche já cadastrada (opcional)
                </label>
                <select
                  value={selectedTenantId}
                  onChange={(e) => handleSelectTenant(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                >
                  <option value="">— Novo Lead (digitar manualmente) —</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.planName} • {formatBRL(t.monthlyFee)}/mês)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    Título do Documento *
                  </label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    Nome da Creche / Empresa *
                  </label>
                  <input
                    required
                    value={recipientCompanyName}
                    onChange={(e) => setRecipientCompanyName(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    CNPJ / CPF (opcional)
                  </label>
                  <input
                    value={recipientCnpj}
                    onChange={(e) => setRecipientCnpj(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    Nome do Responsável *
                  </label>
                  <input
                    required
                    value={recipientContactName}
                    onChange={(e) => setRecipientContactName(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    E-mail do Responsável *
                  </label>
                  <input
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    WhatsApp / Telefone
                  </label>
                  <input
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="5511999999999"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    Plano *
                  </label>
                  <input
                    required
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    Mensalidade (R$) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={monthlyFee}
                    onChange={(e) => setMonthlyFee(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    Taxa de Implantação / Setup (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={setupFee}
                    onChange={(e) => setSetupFee(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    Dias de Teste (Trial)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={trialDays}
                    onChange={(e) => setTrialDays(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    Dia de Vencimento
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={billingDueDay}
                    onChange={(e) => setBillingDueDay(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#6D4C41]">
                    Validade do Link (dias)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={expiresInDays}
                    onChange={(e) => setExpiresInDays(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-[#6D4C41]">
                  Módulos &amp; Níveis nescAU Incluídos
                </label>
                <div className="grid gap-2 rounded-xl border border-[#E8DDD0] bg-[#FAF6F0] p-3 sm:grid-cols-2">
                  {MODULE_LABELS.map(([key, label]) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-2 text-xs text-[#3E2723]"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(modules[key])}
                        onChange={(e) =>
                          setModules({ ...modules, [key]: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#7C4A21]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#6D4C41]">
                  Observações / Condições Específicas (opcional)
                </label>
                <textarea
                  rows={3}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] px-4 py-2 font-semibold text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 font-semibold text-white hover:bg-[#653B19] disabled:opacity-60"
                >
                  {creating ? "Gerando..." : "Gerar Documento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {previewDoc ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs print:static print:bg-white print:p-0">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] shadow-2xl print:max-h-none print:border-none print:shadow-none">
            <div className="flex items-center justify-between border-b border-[#E6D9C8] bg-[#FAF6F0] px-6 py-4 print:hidden">
              <h3 className="text-sm font-bold text-[#3E2723]">
                {previewDoc.title}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#EFE6DA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6 sm:p-10 print:overflow-visible print:p-0">
              <div dangerouslySetInnerHTML={{ __html: previewDoc.html }} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
