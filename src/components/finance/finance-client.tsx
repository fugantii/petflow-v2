"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Ban,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Plus,
  Printer,
  Receipt,
  Sparkles,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import type {
  ExpenseStatus,
  LedgerCategory,
  LedgerStatus,
} from "@prisma/client";
import {
  createManualLedgerAction,
  generateMonthlyLedgersAction,
  markExpensePaidAction,
  rejectLedgerProofAction,
  saveExpenseAction,
  updateLedgerStatusAction,
} from "@/app/actions/finance-actions";
import { ChargeDetailsAccordion } from "@/components/finance/ChargeDetailsAccordion";
import { formatDateBR, getSaoPauloTodayDateString } from "@/lib/date";
import type { ChargeBreakdownItem } from "@/lib/finance-breakdown";
import type { MonthlyBillingPreviewResult } from "@/lib/monthly-billing";
import {
  formatCurrencyBRL,
  formatDecimalCsvBR,
  formatReferenceMonthLabel,
} from "@/lib/pricing";

export interface FinanceLedgerItem {
  id: string;
  tutorId: string;
  tutorName: string;
  dogId: string | null;
  dogName: string | null;
  category: LedgerCategory;
  description: string;
  amount: number;
  referenceMonth: string;
  status: LedgerStatus;
  paidAt: string | null;
  createdAt: string;
  itemsBreakdown: ChargeBreakdownItem[];
  hasPaymentProof: boolean;
  paymentProofStatus: string;
  paymentProofUploadedAt: string | null;
}

export interface FinanceExpenseItem {
  id: string;
  description: string;
  category: string;
  supplierName: string | null;
  amount: number;
  expenseDate: string;
  dueDate: string | null;
  paymentMethod: string;
  status: ExpenseStatus;
  receiptUrl: string | null;
  notes: string | null;
}

export interface FinancePayrollOutflowItem {
  id: string;
  userName: string;
  netAmount: number;
  paidAt: string | null;
  pixKey: string | null;
}

export interface FinanceTutorOption {
  id: string;
  name: string;
  exemptFromServiceFees: boolean;
  dogs: { id: string; name: string }[];
}

interface FinanceClientProps {
  tenantName: string;
  tenantLogoUrl: string | null;
  branchName: string;
  referenceMonth: string;
  ledgerEntries: FinanceLedgerItem[];
  expenses: FinanceExpenseItem[];
  paidPayrolls: FinancePayrollOutflowItem[];
  tutorOptions: FinanceTutorOption[];
}

type FinanceTab = "receivables" | "expenses" | "cashbook";

const LEDGER_CATEGORY_LABELS: Record<LedgerCategory, string> = {
  MONTHLY: "Mensalidade",
  EXTRA_DAY: "Dia Extra",
  HOTEL: "Hotel",
  BATH: "Banho & Tosa",
  STORE: "Loja / PDV",
  LATE_FEE: "Taxa de Atraso",
  DISCOUNT: "Desconto",
};

const LEDGER_STATUS_BADGES: Record<
  LedgerStatus,
  { label: string; className: string }
> = {
  OPEN: { label: "Em Aberto", className: "bg-amber-100 text-amber-900" },
  PAID: { label: "Pago", className: "bg-emerald-100 text-emerald-900" },
  EXEMPT: { label: "Isento", className: "bg-[#FFF8E6] text-[#8A5A00]" },
  WAIVED: { label: "Dispensado", className: "bg-stone-100 text-stone-700" },
};

const EXPENSE_CATEGORIES = [
  "Aluguel & Condomínio",
  "Energia / Água / Internet",
  "Ração & Petiscos",
  "Insumos & Limpeza",
  "Manutenção & Reformas",
  "Veterinário / Saúde",
  "Marketing",
  "Impostos & Taxas",
  "Outros",
] as const;

const PAYMENT_METHODS = [
  "PIX",
  "Boleto",
  "Cartão Corporativo",
  "Transferência",
  "Dinheiro",
] as const;

function csvEscape(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function FinanceClient({
  tenantName,
  tenantLogoUrl,
  branchName,
  referenceMonth,
  ledgerEntries,
  expenses,
  paidPayrolls,
  tutorOptions,
}: FinanceClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<FinanceTab>("receivables");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Filtros Recebimentos
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState<
    "ALL" | LedgerStatus
  >("ALL");

  // Modal Novo Lançamento Manual
  const [manualModalOpen, setManualModalOpen] = useState(false);

  // Fluxo de Validação Prévia de Mensalidades
  const [confirmMonthlyStepOpen, setConfirmMonthlyStepOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] =
    useState<MonthlyBillingPreviewResult | null>(null);
  const [selectedPreviewTutorIds, setSelectedPreviewTutorIds] = useState<
    string[]
  >([]);

  // Modal Visualizar Comprovante
  const [proofModalOpen, setProofModalOpen] = useState(false);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofData, setProofData] = useState<{
    id: string;
    tutorName: string;
    description: string;
    amount: number;
    paymentProofUrl: string;
    paymentProofUploadedAt: string | null;
    paymentProofStatus: string;
  } | null>(null);
  const [manualTutorId, setManualTutorId] = useState(
    tutorOptions[0]?.id ?? ""
  );
  const [manualDogId, setManualDogId] = useState("");
  const [manualCategory, setManualCategory] =
    useState<LedgerCategory>("EXTRA_DAY");
  const [manualDescription, setManualDescription] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const [manualMarkPaid, setManualMarkPaid] = useState(false);

  // Modal Despesa
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<
    string | undefined
  >();
  const [expDescription, setExpDescription] = useState("");
  const [expCategory, setExpCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [expSupplierName, setExpSupplierName] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(() => getSaoPauloTodayDateString());
  const [expDueDate, setExpDueDate] = useState("");
  const [expMethod, setExpMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [expStatus, setExpStatus] = useState<ExpenseStatus>("PAID");
  const [expReceiptUrl, setExpReceiptUrl] = useState("");
  const [expNotes, setExpNotes] = useState("");

  const manualTutor = useMemo(
    () => tutorOptions.find((t) => t.id === manualTutorId) ?? null,
    [tutorOptions, manualTutorId]
  );

  // Resumos Aba 1
  const receivableStats = useMemo(() => {
    const expected = ledgerEntries
      .filter((e) => e.status === "OPEN" || e.status === "PAID")
      .reduce((acc, e) => acc + e.amount, 0);
    const received = ledgerEntries
      .filter((e) => e.status === "PAID")
      .reduce((acc, e) => acc + e.amount, 0);
    const open = ledgerEntries
      .filter((e) => e.status === "OPEN")
      .reduce((acc, e) => acc + e.amount, 0);
    const exemptCount = ledgerEntries.filter(
      (e) => e.status === "EXEMPT" || e.status === "WAIVED"
    ).length;
    return { expected, received, open, exemptCount };
  }, [ledgerEntries]);

  const filteredLedgers = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return ledgerEntries.filter((e) => {
      if (ledgerStatusFilter !== "ALL" && e.status !== ledgerStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        e.tutorName.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        (e.dogName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [ledgerEntries, ledgerSearch, ledgerStatusFilter]);

  // Resumos Aba 2
  const expenseStats = useMemo(() => {
    const paid = expenses
      .filter((e) => e.status === "PAID")
      .reduce((acc, e) => acc + e.amount, 0);
    const pending = expenses
      .filter((e) => e.status === "PENDING")
      .reduce((acc, e) => acc + e.amount, 0);
    return { paid, pending, total: paid + pending };
  }, [expenses]);

  // Consolidação Aba 3 (Livro-Caixa Contábil)
  const cashbook = useMemo(() => {
    const entries: {
      id: string;
      dateIso: string;
      type: "ENTRADA" | "SAIDA";
      origin: string;
      description: string;
      counterparty: string;
      categoryOrMethod: string;
      amount: number;
    }[] = [];

    for (const l of ledgerEntries) {
      if (l.status !== "PAID") continue;
      entries.push({
        id: `in-${l.id}`,
        dateIso: l.paidAt ?? l.createdAt,
        type: l.amount < 0 ? "SAIDA" : "ENTRADA",
        origin: "Recebimento",
        description: l.description,
        counterparty: l.tutorName,
        categoryOrMethod: LEDGER_CATEGORY_LABELS[l.category],
        amount: Math.abs(l.amount),
      });
    }

    for (const e of expenses) {
      if (e.status !== "PAID") continue;
      entries.push({
        id: `exp-${e.id}`,
        dateIso: e.expenseDate,
        type: "SAIDA",
        origin: "Despesa",
        description: e.description,
        counterparty: e.supplierName || "Fornecedor não informado",
        categoryOrMethod: `${e.category} (${e.paymentMethod})`,
        amount: e.amount,
      });
    }

    for (const p of paidPayrolls) {
      entries.push({
        id: `pay-${p.id}`,
        dateIso: p.paidAt ?? `${referenceMonth}-05T12:00:00-03:00`,
        type: "SAIDA",
        origin: "Folha RH",
        description: `Pagamento de Folha (${formatReferenceMonthLabel(referenceMonth)})`,
        counterparty: p.userName,
        categoryOrMethod: p.pixKey ? `PIX: ${p.pixKey}` : "Folha de Pagamento",
        amount: p.netAmount,
      });
    }

    entries.sort(
      (a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime()
    );

    const totalInflows = entries
      .filter((r) => r.type === "ENTRADA")
      .reduce((acc, r) => acc + r.amount, 0);
    const totalOutflows = entries
      .filter((r) => r.type === "SAIDA")
      .reduce((acc, r) => acc + r.amount, 0);
    const netBalance = totalInflows - totalOutflows;

    return { rows: entries, totalInflows, totalOutflows, netBalance };
  }, [ledgerEntries, expenses, paidPayrolls, referenceMonth]);

  function handleMonthChange(nextMonth: string) {
    if (!/^\d{4}-\d{2}$/.test(nextMonth)) return;
    router.push(`/dashboard/financeiro?month=${nextMonth}`);
  }

  function handleGenerateMonthliesDirect() {
    setConfirmMonthlyStepOpen(false);
    setFeedback(null);
    startTransition(async () => {
      const res = await generateMonthlyLedgersAction(referenceMonth);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  async function handleOpenMonthlyPreview() {
    setConfirmMonthlyStepOpen(false);
    setPreviewLoading(true);
    setPreviewModalOpen(true);
    setPreviewData(null);
    setFeedback(null);

    try {
      const res = await fetch("/api/finance/monthly/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referenceMonth }),
      });
      const data = (await res.json()) as MonthlyBillingPreviewResult & {
        error?: string;
      };
      if (!res.ok || data.error) {
        setPreviewModalOpen(false);
        setFeedback({
          type: "error",
          text: data.error ?? "Não foi possível carregar a pré-visualização.",
        });
        return;
      }
      setPreviewData(data);
      setSelectedPreviewTutorIds(data.eligibleTutors.map((t) => t.tutorId));
    } catch {
      setPreviewModalOpen(false);
      setFeedback({
        type: "error",
        text: "Erro de conexão ao carregar validação prévia.",
      });
    } finally {
      setPreviewLoading(false);
    }
  }

  function togglePreviewTutor(tutorId: string) {
    setSelectedPreviewTutorIds((prev) =>
      prev.includes(tutorId)
        ? prev.filter((id) => id !== tutorId)
        : [...prev, tutorId]
    );
  }

  const previewSummary = useMemo(() => {
    if (!previewData) return { count: 0, total: 0 };
    const selectedSet = new Set(selectedPreviewTutorIds);
    const chosen = previewData.eligibleTutors.filter((t) =>
      selectedSet.has(t.tutorId)
    );
    return {
      count: chosen.length,
      total: chosen.reduce((acc, t) => acc + t.totalAmount, 0),
    };
  }, [previewData, selectedPreviewTutorIds]);

  function handleConfirmValidatedMonthlies() {
    if (selectedPreviewTutorIds.length === 0) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await generateMonthlyLedgersAction(
        referenceMonth,
        selectedPreviewTutorIds
      );
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setPreviewModalOpen(false);
        setPreviewData(null);
        router.refresh();
      }
    });
  }

  async function handleOpenProofModal(entryId: string) {
    setProofModalOpen(true);
    setProofLoading(true);
    setProofData(null);
    try {
      const res = await fetch(`/api/finance/invoices/${entryId}/proof`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setProofModalOpen(false);
        setFeedback({
          type: "error",
          text: data.error ?? "Não foi possível carregar o comprovante.",
        });
        return;
      }
      setProofData(data);
    } catch {
      setProofModalOpen(false);
      setFeedback({
        type: "error",
        text: "Erro de conexão ao carregar o comprovante.",
      });
    } finally {
      setProofLoading(false);
    }
  }

  function handleRejectProof(entryId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await rejectLedgerProofAction(entryId);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setProofModalOpen(false);
        setProofData(null);
        router.refresh();
      }
    });
  }

  function handleLedgerStatus(entryId: string, nextStatus: "PAID" | "WAIVED") {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateLedgerStatusAction(entryId, nextStatus);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  function handleCreateManualLedger(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createManualLedgerAction({
        tutorId: manualTutorId,
        dogId: manualDogId || null,
        category: manualCategory,
        description: manualDescription,
        amount: Number(manualAmount),
        referenceMonth,
        markAsPaid: manualMarkPaid,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setManualModalOpen(false);
        setManualDescription("");
        setManualAmount("");
        setManualDogId("");
        router.refresh();
      }
    });
  }

  function openNewExpenseModal() {
    setEditingExpenseId(undefined);
    setExpDescription("");
    setExpCategory(EXPENSE_CATEGORIES[0]);
    setExpSupplierName("");
    setExpAmount("");
    setExpDate(
      referenceMonth === getSaoPauloTodayDateString().slice(0, 7)
        ? getSaoPauloTodayDateString()
        : `${referenceMonth}-10`
    );
    setExpDueDate("");
    setExpMethod(PAYMENT_METHODS[0]);
    setExpStatus("PAID");
    setExpReceiptUrl("");
    setExpNotes("");
    setExpenseModalOpen(true);
  }

  function openEditExpenseModal(item: FinanceExpenseItem) {
    setEditingExpenseId(item.id);
    setExpDescription(item.description);
    setExpCategory(item.category);
    setExpSupplierName(item.supplierName ?? "");
    setExpAmount(String(item.amount));
    setExpDate(item.expenseDate.slice(0, 10));
    setExpDueDate(item.dueDate ? item.dueDate.slice(0, 10) : "");
    setExpMethod(item.paymentMethod);
    setExpStatus(item.status);
    setExpReceiptUrl(item.receiptUrl ?? "");
    setExpNotes(item.notes ?? "");
    setExpenseModalOpen(true);
  }

  function handleSaveExpense(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveExpenseAction({
        id: editingExpenseId,
        description: expDescription,
        category: expCategory,
        supplierName: expSupplierName,
        amount: Number(expAmount),
        expenseDate: expDate,
        dueDate: expDueDate || undefined,
        paymentMethod: expMethod,
        status: expStatus,
        receiptUrl: expReceiptUrl,
        notes: expNotes,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setExpenseModalOpen(false);
        router.refresh();
      }
    });
  }

  function handleMarkExpensePaid(expenseId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await markExpensePaidAction(expenseId);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  function handleExportAccountingCsv() {
    const header = [
      "Data",
      "Tipo",
      "Origem",
      "Descrição",
      "Tutor / Fornecedor / Colaborador",
      "Categoria / Forma Pagamento",
      "Entrada (R$)",
      "Saída (R$)",
    ];

    const lines = cashbook.rows.map((row) => [
      csvEscape(formatDateBR(row.dateIso)),
      csvEscape(row.type === "ENTRADA" ? "Entrada" : "Saída"),
      csvEscape(row.origin),
      csvEscape(row.description),
      csvEscape(row.counterparty),
      csvEscape(row.categoryOrMethod),
      csvEscape(row.type === "ENTRADA" ? formatDecimalCsvBR(row.amount) : "0,00"),
      csvEscape(row.type === "SAIDA" ? formatDecimalCsvBR(row.amount) : "0,00"),
    ]);

    lines.push([
      csvEscape(""),
      csvEscape("RESUMO"),
      csvEscape(branchName),
      csvEscape(`Competência ${formatReferenceMonthLabel(referenceMonth)}`),
      csvEscape("Saldo Líquido: " + formatDecimalCsvBR(cashbook.netBalance)),
      csvEscape(""),
      csvEscape(formatDecimalCsvBR(cashbook.totalInflows)),
      csvEscape(formatDecimalCsvBR(cashbook.totalOutflows)),
    ]);

    const csvContent =
      "\uFEFF" + [header.map(csvEscape).join(";"), ...lines.map((l) => l.join(";"))].join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `livro-caixa-petflow-${referenceMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handlePrintCashbookPdf() {
    setActiveTab("cashbook");
    setTimeout(() => {
      window.print();
    }, 80);
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho Tela (oculto na impressão A4) */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
            <Wallet className="h-5 w-5 text-[#7C4A21]" />
            Financeiro, Despesas & Livro-Caixa Contábil
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Gestão financeira completa da filial <strong>{branchName}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold uppercase text-[#6D4C41]">
            Competência:
          </label>
          <input
            type="month"
            value={referenceMonth}
            onChange={(e) => handleMonthChange(e.target.value)}
            className="rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm font-semibold text-[#3E2723]"
          />
        </div>
      </div>

      {/* Abas */}
      <div className="flex flex-wrap gap-2 border-b border-[#E6D9C8] pb-3 print:hidden">
        <button
          type="button"
          onClick={() => setActiveTab("receivables")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
            activeTab === "receivables"
              ? "bg-[#7C4A21] text-white"
              : "bg-white text-[#3E2723] border border-[#E6D9C8] hover:bg-[#FAF6F0]"
          }`}
        >
          <CreditCard className="h-4 w-4" />
          Recebimentos & Mensalidades ({ledgerEntries.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("expenses")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
            activeTab === "expenses"
              ? "bg-[#7C4A21] text-white"
              : "bg-white text-[#3E2723] border border-[#E6D9C8] hover:bg-[#FAF6F0]"
          }`}
        >
          <Receipt className="h-4 w-4" />
          Despesas ({expenses.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("cashbook")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
            activeTab === "cashbook"
              ? "bg-[#7C4A21] text-white"
              : "bg-white text-[#3E2723] border border-[#E6D9C8] hover:bg-[#FAF6F0]"
          }`}
        >
          <FileSpreadsheet className="h-4 w-4" />
          Livro-Caixa Contábil
        </button>
      </div>

      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm print:hidden ${
            feedback.type === "success"
              ? "border-[#CFE2C8] bg-[#F3F9F0] text-[#2B5924]"
              : "border-[#E5B8B2] bg-[#FDF3F2] text-[#8E2A20]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* ================================================================== */}
      {/* ABA 1: RECEBIMENTOS & MENSALIDADES                                 */}
      {/* ================================================================== */}
      {activeTab === "receivables" ? (
        <div className="space-y-5 print:hidden">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Previsto ({formatReferenceMonthLabel(referenceMonth)})
              </p>
              <p className="mt-2 text-2xl font-bold text-[#3E2723]">
                {formatCurrencyBRL(receivableStats.expected)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Recebido
              </p>
              <p className="mt-2 text-2xl font-bold text-emerald-700">
                {formatCurrencyBRL(receivableStats.received)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Em Aberto
              </p>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                {formatCurrencyBRL(receivableStats.open)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Isentos / Dispensados
              </p>
              <p className="mt-2 text-2xl font-bold text-[#7C4A21]">
                {receivableStats.exemptCount}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Filtrar tutor, cão ou descrição..."
                className="rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs text-[#3E2723] sm:w-64"
              />
              <select
                value={ledgerStatusFilter}
                onChange={(e) =>
                  setLedgerStatusFilter(e.target.value as "ALL" | LedgerStatus)
                }
                className="rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs text-[#3E2723]"
              >
                <option value="ALL">Todos os status</option>
                <option value="OPEN">Em Aberto</option>
                <option value="PAID">Pago</option>
                <option value="EXEMPT">Isento</option>
                <option value="WAIVED">Dispensado</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmMonthlyStepOpen(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#7C4A21] bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA] disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                Gerar Mensalidades do Mês
              </button>
              <button
                type="button"
                onClick={() => setManualModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
              >
                <Plus className="h-4 w-4" />
                Novo Lançamento Manual
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E6D9C8] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-[#EFE6DA] bg-[#FAF6F0] text-xs font-semibold uppercase text-[#6D4C41]">
                  <tr>
                    <th className="px-4 py-3">Tutor / Cão</th>
                    <th className="px-4 py-3">Categoria</th>
                    <th className="px-4 py-3">Descrição</th>
                    <th className="px-4 py-3 text-right">Valor</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6DA]">
                  {filteredLedgers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-sm text-[#6D4C41]"
                      >
                        Nenhum lançamento encontrado nesta competência.
                      </td>
                    </tr>
                  ) : (
                    filteredLedgers.map((entry) => {
                      const badge = LEDGER_STATUS_BADGES[entry.status];
                      return (
                        <tr key={entry.id} className="hover:bg-[#FAF6F0]/40">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#3E2723]">
                              {entry.tutorName}
                            </p>
                            {entry.dogName ? (
                              <p className="text-xs text-[#6D4C41]">
                                Cão: {entry.dogName}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#6D4C41]">
                            {LEDGER_CATEGORY_LABELS[entry.category]}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#3E2723]">
                            <p>{entry.description}</p>
                            {entry.paidAt ? (
                              <p className="text-[11px] text-emerald-700">
                                Pago em {formatDateBR(entry.paidAt)}
                              </p>
                            ) : null}
                            <div className="mt-2">
                              <ChargeDetailsAccordion
                                items={entry.itemsBreakdown}
                                totalAmount={entry.amount}
                                compact
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-[#3E2723]">
                            {formatCurrencyBRL(entry.amount)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                              {entry.hasPaymentProof &&
                              entry.paymentProofStatus === "PENDING_REVIEW" ? (
                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                                  Comprovante anexado
                                </span>
                              ) : entry.paymentProofStatus === "REJECTED" ? (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                                  Comprovante recusado
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {entry.status === "OPEN" ? (
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {entry.hasPaymentProof ? (
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() =>
                                      void handleOpenProofModal(entry.id)
                                    }
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    Ver comprovante
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() =>
                                    handleLedgerStatus(entry.id, "PAID")
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {entry.paymentProofStatus === "PENDING_REVIEW"
                                    ? "Confirmar Pagamento"
                                    : "Dar Baixa (Pago)"}
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() =>
                                    handleLedgerStatus(entry.id, "WAIVED")
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1 text-xs font-semibold text-[#6D4C41] hover:bg-[#FAF6F0] disabled:opacity-50"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                  Isentar
                                </button>
                              </div>
                            ) : entry.hasPaymentProof ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleOpenProofModal(entry.id)
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1 text-xs font-semibold text-[#6D4C41] hover:bg-[#FAF6F0]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Ver comprovante
                              </button>
                            ) : (
                              <span className="text-xs text-[#8D6E63]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* ================================================================== */}
      {/* ABA 2: DESPESAS                                                    */}
      {/* ================================================================== */}
      {activeTab === "expenses" ? (
        <div className="space-y-5 print:hidden">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Despesas Pagas ({formatReferenceMonthLabel(referenceMonth)})
              </p>
              <p className="mt-2 text-2xl font-bold text-[#8E2A20]">
                {formatCurrencyBRL(expenseStats.paid)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Pendentes de Pagamento
              </p>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                {formatCurrencyBRL(expenseStats.pending)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Total Lançado no Mês
              </p>
              <p className="mt-2 text-2xl font-bold text-[#3E2723]">
                {formatCurrencyBRL(expenseStats.total)}
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={openNewExpenseModal}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
            >
              <Plus className="h-4 w-4" />
              Nova Despesa
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E6D9C8] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-[#EFE6DA] bg-[#FAF6F0] text-xs font-semibold uppercase text-[#6D4C41]">
                  <tr>
                    <th className="px-4 py-3">Data</th>
                    <th className="px-4 py-3">Descrição / Fornecedor</th>
                    <th className="px-4 py-3">Categoria / Pagamento</th>
                    <th className="px-4 py-3 text-right">Valor</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6DA]">
                  {expenses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-sm text-[#6D4C41]"
                      >
                        Nenhuma despesa lançada nesta competência.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-[#FAF6F0]/40">
                        <td className="px-4 py-3 text-xs font-medium text-[#3E2723]">
                          {formatDateBR(exp.expenseDate)}
                          {exp.dueDate ? (
                            <p className="text-[11px] text-[#8D6E63]">
                              Venc.: {formatDateBR(exp.dueDate)}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-bold text-[#3E2723]">
                            {exp.description}
                          </p>
                          <p className="text-[11px] text-[#6D4C41]">
                            {exp.supplierName || "Sem fornecedor"}
                            {exp.notes ? ` • ${exp.notes}` : ""}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#6D4C41]">
                          <p className="font-medium text-[#3E2723]">
                            {exp.category}
                          </p>
                          <p className="text-[11px]">{exp.paymentMethod}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-[#3E2723]">
                          {formatCurrencyBRL(exp.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              exp.status === "PAID"
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {exp.status === "PAID" ? "Paga" : "Pendente"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {exp.status === "PENDING" ? (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleMarkExpensePaid(exp.id)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Pagar
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => openEditExpenseModal(exp)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-[#7C4A21]" />
                              Editar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* ================================================================== */}
      {/* ABA 3: LIVRO-CAIXA CONTÁBIL (ENTRADAS x SAÍDAS + CSV + PDF A4)     */}
      {/* ================================================================== */}
      {activeTab === "cashbook" ? (
        <div className="space-y-5">
          {/* Cabeçalho exclusivo de Impressão A4 */}
          <div className="hidden items-center justify-between border-b-2 border-[#7C4A21] pb-4 print:flex">
            <div className="flex items-center gap-4">
              {tenantLogoUrl ? (
                <Image
                  src={tenantLogoUrl}
                  alt={tenantName}
                  width={140}
                  height={56}
                  unoptimized
                  className="h-14 w-auto max-w-[140px] object-contain"
                />
              ) : null}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#7C4A21]">
                  PetFlow • Livro-Caixa Contábil
                </p>
                <h1 className="text-lg font-bold text-[#3E2723]">
                  {tenantName} — {branchName}
                </h1>
                <p className="text-xs text-[#6D4C41]">
                  Competência: {formatReferenceMonthLabel(referenceMonth)}
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-[#6D4C41]">
              Emitido em {formatDateBR(getSaoPauloTodayDateString())}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <p className="text-xs text-[#6D4C41]">
              Consolida automaticamente recebimentos pagos (<strong>Entradas</strong>) e despesas pagas + folha RH paga (<strong>Saídas</strong>) em{" "}
              <strong>{formatReferenceMonthLabel(referenceMonth)}</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportAccountingCsv}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#7C4A21] bg-white px-4 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#FAF6F0]"
              >
                <Download className="h-4 w-4" />
                Exportar CSV Contábil (Excel)
              </button>
              <button
                type="button"
                onClick={handlePrintCashbookPdf}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
              >
                <Printer className="h-4 w-4" />
                Imprimir / Salvar PDF Contábil
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs print:border-[#DFD2C0]">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                  Total Entradas
                </p>
                <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-700">
                {formatCurrencyBRL(cashbook.totalInflows)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs print:border-[#DFD2C0]">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                  Total Saídas (Despesas + Folha)
                </p>
                <ArrowDownCircle className="h-4 w-4 text-[#8E2A20]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#8E2A20]">
                {formatCurrencyBRL(cashbook.totalOutflows)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs print:border-[#DFD2C0]">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                  Saldo Líquido do Mês
                </p>
                <Wallet className="h-4 w-4 text-[#7C4A21]" />
              </div>
              <p
                className={`mt-2 text-2xl font-bold ${
                  cashbook.netBalance >= 0
                    ? "text-[#3E2723]"
                    : "text-[#8E2A20]"
                }`}
              >
                {formatCurrencyBRL(cashbook.netBalance)}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E6D9C8] bg-white shadow-xs print:overflow-visible">
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-[#EFE6DA] bg-[#FAF6F0] text-xs font-semibold uppercase text-[#6D4C41]">
                  <tr>
                    <th className="px-4 py-3">Data</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Origem</th>
                    <th className="px-4 py-3">Descrição</th>
                    <th className="px-4 py-3">Pessoa / Fornecedor</th>
                    <th className="px-4 py-3 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6DA]">
                  {cashbook.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-8 text-center text-sm text-[#6D4C41]"
                      >
                        Nenhuma movimentação paga registrada nesta competência.
                      </td>
                    </tr>
                  ) : (
                    cashbook.rows.map((row) => (
                      <tr key={row.id}>
                        <td className="px-4 py-2.5 text-xs text-[#3E2723]">
                          {formatDateBR(row.dateIso)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              row.type === "ENTRADA"
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-red-100 text-red-900"
                            }`}
                          >
                            {row.type === "ENTRADA" ? "Entrada" : "Saída"}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[#6D4C41]">
                          {row.origin}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[#3E2723]">
                          <p className="font-medium">{row.description}</p>
                          <p className="text-[11px] text-[#8D6E63]">
                            {row.categoryOrMethod}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[#6D4C41]">
                          {row.counterparty}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right text-xs font-bold ${
                            row.type === "ENTRADA"
                              ? "text-emerald-700"
                              : "text-[#8E2A20]"
                          }`}
                        >
                          {row.type === "ENTRADA" ? "+" : "-"}{" "}
                          {formatCurrencyBRL(row.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* MODAL NOVO LANÇAMENTO MANUAL */}
      {manualModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 print:hidden">
          <div className="w-full max-w-lg rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="text-lg font-semibold text-[#3E2723]">
                Novo Lançamento Manual ({formatReferenceMonthLabel(referenceMonth)})
              </h3>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateManualLedger} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Tutor *
                </label>
                <select
                  required
                  value={manualTutorId}
                  onChange={(e) => {
                    setManualTutorId(e.target.value);
                    setManualDogId("");
                  }}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                >
                  {tutorOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Cão (opcional)
                  </label>
                  <select
                    value={manualDogId}
                    onChange={(e) => setManualDogId(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    <option value="">Geral do tutor</option>
                    {manualTutor?.dogs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Categoria *
                  </label>
                  <select
                    value={manualCategory}
                    onChange={(e) =>
                      setManualCategory(e.target.value as LedgerCategory)
                    }
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    <option value="EXTRA_DAY">Dia Extra</option>
                    <option value="HOTEL">Hotel</option>
                    <option value="BATH">Banho & Tosa</option>
                    <option value="LATE_FEE">Taxa de Atraso</option>
                    <option value="STORE">Loja / Produtos</option>
                    <option value="DISCOUNT">Desconto (-)</option>
                    <option value="MONTHLY">Mensalidade</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Descrição *
                </label>
                <input
                  required
                  value={manualDescription}
                  onChange={(e) => setManualDescription(e.target.value)}
                  placeholder="Ex: Diária extra de terça-feira..."
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Valor (R$) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#3E2723]">
                <input
                  type="checkbox"
                  checked={manualMarkPaid}
                  onChange={(e) => setManualMarkPaid(e.target.checked)}
                  className="accent-[#7C4A21]"
                />
                Já foi pago (baixar imediatamente como Pago)
              </label>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending || !manualTutorId}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Registrar Lançamento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL DESPESA */}
      {expenseModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 print:hidden">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="text-lg font-semibold text-[#3E2723]">
                {editingExpenseId ? "Editar Despesa" : "Nova Despesa da Filial"}
              </h3>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Descrição *
                </label>
                <input
                  required
                  value={expDescription}
                  onChange={(e) => setExpDescription(e.target.value)}
                  placeholder="Ex: Conta de Energia, Compra de Ração..."
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Categoria *
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Fornecedor
                  </label>
                  <input
                    value={expSupplierName}
                    onChange={(e) => setExpSupplierName(e.target.value)}
                    placeholder="Nome da empresa/fornecedor"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Valor (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Data da Despesa *
                  </label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Vencimento
                  </label>
                  <input
                    type="date"
                    value={expDueDate}
                    onChange={(e) => setExpDueDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Forma de Pagamento *
                  </label>
                  <select
                    value={expMethod}
                    onChange={(e) => setExpMethod(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Status *
                  </label>
                  <select
                    value={expStatus}
                    onChange={(e) =>
                      setExpStatus(e.target.value as ExpenseStatus)
                    }
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    <option value="PAID">Paga</option>
                    <option value="PENDING">Pendente</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  URL do Recibo / Nota (opcional)
                </label>
                <input
                  value={expReceiptUrl}
                  onChange={(e) => setExpReceiptUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Salvar Despesa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
      {/* ================================================================== */}
      {/* MODAL ETAPA 1: PERGUNTA DE VALIDAÇÃO PRÉVIA DE MENSALIDADES        */}
      {/* ================================================================== */}
      {confirmMonthlyStepOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs print:hidden">
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#7C4A21]">
                  Competência {formatReferenceMonthLabel(referenceMonth)}
                </p>
                <h3 className="mt-1 text-base font-bold text-[#3E2723]">
                  Você quer validar antes de gerar as cobranças?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmMonthlyStepOpen(false)}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white p-1.5 text-[#3E2723]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-[#6D4C41]">
              Na validação prévia você confere os valores, descontos de irmãos e pode desmarcar algum tutor antes de gravar no financeiro.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmMonthlyStepOpen(false)}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleGenerateMonthliesDirect}
                className="cursor-pointer rounded-xl border border-[#7C4A21] bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#7C4A21] hover:bg-[#EFE6DA] disabled:opacity-50"
              >
                Não, gerar direto
              </button>
              <button
                type="button"
                onClick={() => void handleOpenMonthlyPreview()}
                className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-bold text-white hover:bg-[#653B19]"
              >
                Sim, validar antes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ================================================================== */}
      {/* MODAL ETAPA 2: VALIDAÇÃO PRÉVIA DAS MENSALIDADES EM ABERTO         */}
      {/* ================================================================== */}
      {previewModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs print:hidden">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E6D9C8] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE6DA] bg-[#FAF6F0] px-5 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#7C4A21]">
                  Conferência Prévia • {formatReferenceMonthLabel(referenceMonth)}
                </p>
                <h3 className="text-base font-bold text-[#3E2723]">
                  Validação das Mensalidades em Aberto
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white p-1.5 text-[#3E2723]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {previewLoading ? (
                <div className="py-12 text-center text-sm text-[#6D4C41]">
                  Calculando mensalidades elegíveis da filial...
                </div>
              ) : previewData ? (
                <>
                  {previewData.eligibleTutors.length === 0 ? (
                    <div className="rounded-xl border border-[#E8DDD0] bg-[#FAF6F0] p-5 text-center text-sm text-[#6D4C41]">
                      Nenhuma mensalidade pendente de geração encontrada para{" "}
                      {formatReferenceMonthLabel(referenceMonth)}.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {previewData.eligibleTutors.map((item) => {
                        const checked = selectedPreviewTutorIds.includes(
                          item.tutorId
                        );
                        return (
                          <div
                            key={item.tutorId}
                            className={`space-y-2.5 rounded-xl border p-4 transition ${
                              checked
                                ? "border-[#7C4A21] bg-white"
                                : "border-[#E8DDD0] bg-[#FAF6F0]/50 opacity-75"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="flex cursor-pointer items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    togglePreviewTutor(item.tutorId)
                                  }
                                  className="h-4 w-4 accent-[#7C4A21]"
                                />
                                <div>
                                  <p className="text-sm font-bold text-[#3E2723]">
                                    {item.tutorName}
                                  </p>
                                  <p className="text-xs text-[#6D4C41]">
                                    {item.dogsCount} cão(ães):{" "}
                                    {item.dogNames.join(", ") || "—"}
                                  </p>
                                </div>
                              </label>
                              <span className="text-base font-bold text-[#7C4A21]">
                                {item.exemptFromServiceFees
                                  ? "Isento (R$ 0,00)"
                                  : formatCurrencyBRL(item.totalAmount)}
                              </span>
                            </div>

                            <ChargeDetailsAccordion
                              items={item.itemsBreakdown}
                              totalAmount={item.totalAmount}
                              compact
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {previewData.alreadyGeneratedTutors.length > 0 ? (
                    <div className="rounded-xl border border-[#E8DDD0] bg-[#FAF6F0] p-4">
                      <p className="text-xs font-bold uppercase text-[#6D4C41]">
                        Já geradas anteriormente (
                        {previewData.alreadyGeneratedTutors.length})
                      </p>
                      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {previewData.alreadyGeneratedTutors.map((prev) => (
                          <div
                            key={prev.tutorId}
                            className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 text-xs text-[#6D4C41]"
                          >
                            <span className="truncate font-medium text-[#3E2723]">
                              {prev.tutorName}
                            </span>
                            <span className="shrink-0 font-semibold">
                              {formatCurrencyBRL(prev.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE6DA] bg-[#FAF6F0] px-5 py-4">
              <p className="text-xs font-semibold text-[#3E2723]">
                {previewSummary.count} cobranças selecionadas • Total:{" "}
                <span className="text-sm font-bold text-[#7C4A21]">
                  {formatCurrencyBRL(previewSummary.total)}
                </span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={
                    isPending ||
                    previewLoading ||
                    previewSummary.count === 0
                  }
                  onClick={handleConfirmValidatedMonthlies}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-xs font-bold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending
                    ? "Gerando..."
                    : `Validado — Gerar Cobranças (${previewSummary.count})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ================================================================== */}
      {/* MODAL VISUALIZAR & CONFERIR COMPROVANTE DE PAGAMENTO               */}
      {/* ================================================================== */}
      {proofModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs print:hidden">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E6D9C8] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE6DA] bg-[#FAF6F0] px-5 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#7C4A21]">
                  Conferência de Comprovante Pix
                </p>
                <h3 className="text-base font-bold text-[#3E2723]">
                  {proofData
                    ? `${proofData.tutorName} • ${formatCurrencyBRL(proofData.amount)}`
                    : "Carregando comprovante..."}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProofModalOpen(false);
                  setProofData(null);
                }}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white p-1.5 text-[#3E2723]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {proofLoading ? (
                <div className="py-12 text-center text-sm text-[#6D4C41]">
                  Carregando arquivo do comprovante...
                </div>
              ) : proofData ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#6D4C41]">
                    {proofData.description}
                    {proofData.paymentProofUploadedAt
                      ? ` • Enviado em ${formatDateBR(proofData.paymentProofUploadedAt)}`
                      : ""}
                  </p>
                  {proofData.paymentProofUrl.startsWith(
                    "data:application/pdf"
                  ) ? (
                    <iframe
                      src={proofData.paymentProofUrl}
                      title="Comprovante PDF"
                      className="h-[55vh] w-full rounded-xl border border-[#E6D9C8]"
                    />
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={proofData.paymentProofUrl}
                        alt="Comprovante de pagamento"
                        className="mx-auto max-h-[55vh] w-auto rounded-lg object-contain"
                      />
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {proofData && proofData.paymentProofStatus !== "APPROVED" ? (
              <div className="flex flex-wrap justify-end gap-2 border-t border-[#EFE6DA] bg-[#FAF6F0] px-5 py-4">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleRejectProof(proofData.id)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  Recusar Comprovante
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    const id = proofData.id;
                    setProofModalOpen(false);
                    setProofData(null);
                    handleLedgerStatus(id, "PAID");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar Pagamento
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
