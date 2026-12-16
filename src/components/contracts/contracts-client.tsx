"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeDollarSign,
  CheckCircle2,
  FileCheck2,
  FilePlus2,
  FileSignature,
  Printer,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import type { ContractStatus, ContractType } from "@prisma/client";
import {
  approveAdaptationAction,
  cancelContractAction,
  generateContractAction,
} from "@/app/actions/contract-actions";
import { saveBranchPricingAction } from "@/app/actions/team-actions";
import { formatDateBR, formatTimeSP } from "@/lib/date";
import { sanitizeContractHtml } from "@/lib/html-security";
import {
  calculateTutorMonthlyFee,
  formatCurrencyBRL,
  type BranchPricingConfig,
} from "@/lib/pricing";

export interface PendingAdaptationItem {
  attendanceId: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  date: string;
  adaptationReport: string;
  primaryTutorId: string | null;
  primaryTutorName: string | null;
  primaryTutorEmail: string | null;
}

export interface ContractTutorOption {
  id: string;
  name: string;
  email: string;
  phone: string;
  exemptFromServiceFees: boolean;
  hasSignedContract: boolean;
  dogs: {
    id: string;
    name: string;
    breed: string;
    fixedWeekdays: number[];
    isActive: boolean;
  }[];
}

export interface ContractListItem {
  id: string;
  tutorId: string;
  tutorName: string;
  tutorEmail: string;
  type: ContractType;
  title: string;
  contentHtml: string;
  monthlyAmount: number;
  status: ContractStatus;
  signedAt: string | null;
  signedIp: string | null;
  createdAt: string;
}

interface ContractsClientProps {
  tenantName: string;
  branchName: string;
  pricing: BranchPricingConfig;
  pendingAdaptations: PendingAdaptationItem[];
  tutorOptions: ContractTutorOption[];
  contracts: ContractListItem[];
}

const CONTRACT_TYPE_BADGES: Record<
  ContractType,
  { label: string; className: string }
> = {
  INITIAL: {
    label: "Contrato Inicial",
    className: "bg-[#EFE6DA] text-[#5D3718] border border-[#DFD2C0]",
  },
  ADDENDUM: {
    label: "Aditivo Creche",
    className: "bg-sky-50 text-sky-900 border border-sky-200",
  },
  HOTEL: {
    label: "Contrato de Hotel",
    className: "bg-amber-50 text-amber-900 border border-amber-200",
  },
};

const CONTRACT_STATUS_BADGES: Record<
  ContractStatus,
  { label: string; className: string }
> = {
  PENDING_SIGNATURE: {
    label: "Aguardando Assinatura",
    className: "bg-amber-100 text-amber-900 border border-amber-200",
  },
  SIGNED: {
    label: "Assinado Digitalmente",
    className: "bg-emerald-100 text-emerald-900 border border-emerald-200",
  },
  CANCELED: {
    label: "Cancelado",
    className: "bg-stone-100 text-stone-600 border border-stone-200",
  },
};

export function ContractsClient({
  tenantName,
  branchName,
  pricing,
  pendingAdaptations,
  tutorOptions,
  contracts,
}: ContractsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [justApprovedTutor, setJustApprovedTutor] = useState<{
    tutorId: string;
    tutorName: string;
    dogName: string;
  } | null>(null);

  // Atalho Tabela de Preços
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [price1xWeek, setPrice1xWeek] = useState(String(pricing.price1xWeek));
  const [price2xWeek, setPrice2xWeek] = useState(String(pricing.price2xWeek));
  const [price3xWeek, setPrice3xWeek] = useState(String(pricing.price3xWeek));
  const [price4xWeek, setPrice4xWeek] = useState(String(pricing.price4xWeek));
  const [price5xWeek, setPrice5xWeek] = useState(String(pricing.price5xWeek));
  const [extraDayPrice, setExtraDayPrice] = useState(
    String(pricing.extraDayPrice)
  );
  const [defaultHotelDailyRate, setDefaultHotelDailyRate] = useState(
    String(pricing.defaultHotelDailyRate)
  );
  const [siblingDiscountPercent, setSiblingDiscountPercent] = useState(
    String(pricing.siblingDiscountPercent)
  );
  const [lateFeeBlockMinutes, setLateFeeBlockMinutes] = useState(
    String(pricing.lateFeeBlockMinutes)
  );
  const [lateFeePerBlock, setLateFeePerBlock] = useState(
    String(pricing.lateFeePerBlock)
  );

  // Gerar Contrato / Aditivo
  const [selectedTutorId, setSelectedTutorId] = useState(
    tutorOptions[0]?.id ?? ""
  );
  const [contractType, setContractType] = useState<ContractType>("INITIAL");
  const [contractNotes, setContractNotes] = useState("");

  // Filtros da lista
  const [statusFilter, setStatusFilter] = useState<"ALL" | ContractStatus>("ALL");
  const [search, setSearch] = useState("");

  // Modal de Visualização / Impressão
  const [viewingContract, setViewingContract] =
    useState<ContractListItem | null>(null);

  const selectedTutor = useMemo(
    () => tutorOptions.find((t) => t.id === selectedTutorId) ?? null,
    [tutorOptions, selectedTutorId]
  );

  const feePreview = useMemo(() => {
    if (!selectedTutor) return null;
    return calculateTutorMonthlyFee({
      dogs: selectedTutor.dogs,
      pricing,
      exemptFromServiceFees: selectedTutor.exemptFromServiceFees,
    });
  }, [selectedTutor, pricing]);

  const filteredContracts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contracts.filter((c) => {
      if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.tutorName.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q)
      );
    });
  }, [contracts, statusFilter, search]);

  function handleApproveAdaptation(item: PendingAdaptationItem) {
    setFeedback(null);
    startTransition(async () => {
      const res = await approveAdaptationAction(item.attendanceId);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        if (res.tutorId && res.tutorName) {
          setJustApprovedTutor({
            tutorId: res.tutorId,
            tutorName: res.tutorName,
            dogName: res.dogName ?? item.dogName,
          });
          setSelectedTutorId(res.tutorId);
          setContractType("INITIAL");
        }
        router.refresh();
      }
    });
  }

  function handleGenerateContract(
    tutorIdOverride?: string,
    typeOverride?: ContractType
  ) {
    const targetTutorId = tutorIdOverride ?? selectedTutorId;
    const targetType = typeOverride ?? contractType;
    if (!targetTutorId) return;

    setFeedback(null);
    startTransition(async () => {
      const res = await generateContractAction({
        tutorId: targetTutorId,
        type: targetType,
        notes: tutorIdOverride ? undefined : contractNotes,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setContractNotes("");
        setJustApprovedTutor(null);
        router.refresh();
      }
    });
  }

  function handleCancelContract(contractId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await cancelContractAction(contractId);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  function handleSavePricing(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveBranchPricingAction({
        price1xWeek: Number(price1xWeek),
        price2xWeek: Number(price2xWeek),
        price3xWeek: Number(price3xWeek),
        price4xWeek: Number(price4xWeek),
        price5xWeek: Number(price5xWeek),
        extraDayPrice: Number(extraDayPrice),
        defaultHotelDailyRate: Number(defaultHotelDailyRate),
        siblingDiscountPercent: Number(siblingDiscountPercent),
        lateFeeBlockMinutes: Number(lateFeeBlockMinutes),
        lateFeePerBlock: Number(lateFeePerBlock),
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setShowPricingModal(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <div className="space-y-6 print:hidden">
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
              <FileSignature className="h-5 w-5 text-[#7C4A21]" />
              Contratos, Aditivos & Aprovação de Adaptação
            </h2>
            <p className="text-sm text-[#6D4C41]">
              Folha única por tutor, desconto automático de irmãos, aprovação de adaptação e assinatura digital com IP.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPricingModal(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#FAF6F0]"
            >
              <BadgeDollarSign className="h-4 w-4" />
              Tabela de Preços da Unidade
            </button>
            <Link
              href="/dashboard/configuracoes"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
            >
              <Settings className="h-3.5 w-3.5" />
              Configurações
            </Link>
          </div>
        </div>

        {/* Resumo rápido da Tabela de Preços */}
        <div className="grid gap-2.5 rounded-2xl border border-[#E6D9C8] bg-white p-4 text-xs sm:grid-cols-4 lg:grid-cols-8">
          <div>
            <span className="text-[#8D6E63]">1x/sem</span>
            <p className="font-bold text-[#3E2723]">
              {formatCurrencyBRL(pricing.price1xWeek)}
            </p>
          </div>
          <div>
            <span className="text-[#8D6E63]">2x/sem</span>
            <p className="font-bold text-[#3E2723]">
              {formatCurrencyBRL(pricing.price2xWeek)}
            </p>
          </div>
          <div>
            <span className="text-[#8D6E63]">3x/sem</span>
            <p className="font-bold text-[#3E2723]">
              {formatCurrencyBRL(pricing.price3xWeek)}
            </p>
          </div>
          <div>
            <span className="text-[#8D6E63]">4x/sem</span>
            <p className="font-bold text-[#3E2723]">
              {formatCurrencyBRL(pricing.price4xWeek)}
            </p>
          </div>
          <div>
            <span className="text-[#8D6E63]">5x/sem</span>
            <p className="font-bold text-[#3E2723]">
              {formatCurrencyBRL(pricing.price5xWeek)}
            </p>
          </div>
          <div>
            <span className="text-[#8D6E63]">Dia Extra</span>
            <p className="font-bold text-[#3E2723]">
              {formatCurrencyBRL(pricing.extraDayPrice)}
            </p>
          </div>
          <div>
            <span className="text-[#8D6E63]">Hotel/dia</span>
            <p className="font-bold text-[#3E2723]">
              {formatCurrencyBRL(pricing.defaultHotelDailyRate)}
            </p>
          </div>
          <div>
            <span className="text-[#8D6E63]">2º+ Cão</span>
            <p className="font-bold text-[#7C4A21]">
              -{pricing.siblingDiscountPercent}%
            </p>
          </div>
        </div>

        {feedback ? (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "success"
                ? "border-[#CFE2C8] bg-[#F3F9F0] text-[#2B5924]"
                : "border-[#E5B8B2] bg-[#FDF3F2] text-[#8E2A20]"
            }`}
          >
            {feedback.text}
          </div>
        ) : null}

        {justApprovedTutor ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#7C4A21] bg-[#FFFDF9] p-4 shadow-xs">
            <div>
              <p className="text-sm font-bold text-[#3E2723]">
                Adaptação de {justApprovedTutor.dogName} aprovada!
              </p>
              <p className="text-xs text-[#6D4C41]">
                Deseja gerar o Contrato Inicial para{" "}
                <strong>{justApprovedTutor.tutorName}</strong> agora?
              </p>
            </div>
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                handleGenerateContract(justApprovedTutor.tutorId, "INITIAL")
              }
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
            >
              <FilePlus2 className="h-4 w-4" />
              Gerar Contrato Inicial
            </button>
          </div>
        ) : null}

        {/* ================================================================== */}
        {/* SEÇÃO 1: ADAPTAÇÕES PENDENTES DE APROVAÇÃO                         */}
        {/* ================================================================== */}
        <section className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#3E2723]">
              <Sparkles className="h-4 w-4 text-[#7C4A21]" />
              Adaptações Pendentes de Aprovação ({pendingAdaptations.length})
            </h3>
          </div>

          {pendingAdaptations.length === 0 ? (
            <p className="rounded-xl bg-[#FAF6F0] px-4 py-3 text-xs text-[#6D4C41]">
              Nenhuma adaptação aguardando aprovação no momento.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {pendingAdaptations.map((item) => (
                <div
                  key={item.attendanceId}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/70 p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#3E2723]">
                        {item.dogName}{" "}
                        <span className="font-normal text-[#6D4C41]">
                          ({item.dogBreed})
                        </span>
                      </p>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#7C4A21]">
                        {formatDateBR(item.date)}
                      </span>
                    </div>
                    <p className="text-xs text-[#6D4C41]">
                      <strong>Tutor:</strong>{" "}
                      {item.primaryTutorName ?? "Não vinculado"}
                      {item.primaryTutorEmail
                        ? ` (${item.primaryTutorEmail})`
                        : ""}
                    </p>
                    <div className="rounded-lg border border-[#E6D9C8] bg-white p-2.5 text-xs leading-relaxed text-[#3E2723]">
                      {item.adaptationReport}
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleApproveAdaptation(item)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Aprovar Adaptação & Liberar Relatório ao Tutor
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ================================================================== */}
        {/* SEÇÃO 2: GERAR CONTRATO INICIAL / ADITIVO (FOLHA ÚNICA)           */}
        {/* ================================================================== */}
        <section className="space-y-4 rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[#3E2723]">
            <FilePlus2 className="h-4 w-4 text-[#7C4A21]" />
            Gerar Contrato Inicial ou Aditivo Contratual
          </h3>

          {tutorOptions.length === 0 ? (
            <p className="text-sm text-[#6D4C41]">
              Nenhum tutor cadastrado nesta filial ainda.
            </p>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Tutor Responsável *
                  </label>
                  <select
                    value={selectedTutorId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedTutorId(nextId);
                      const t = tutorOptions.find((x) => x.id === nextId);
                      if (t?.hasSignedContract) {
                        setContractType("ADDENDUM");
                      } else {
                        setContractType("INITIAL");
                      }
                    }}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    {tutorOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.dogs.length} cão(es))
                        {t.exemptFromServiceFees ? " • Sócio/Equipe" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Tipo de Documento *
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setContractType("INITIAL")}
                      className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        contractType === "INITIAL"
                          ? "border-[#7C4A21] bg-[#7C4A21] text-white"
                          : "border-[#DFD2C0] bg-[#FAF6F0] text-[#3E2723]"
                      }`}
                    >
                      Contrato Inicial
                    </button>
                    <button
                      type="button"
                      onClick={() => setContractType("ADDENDUM")}
                      className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        contractType === "ADDENDUM"
                          ? "border-[#7C4A21] bg-[#7C4A21] text-white"
                          : "border-[#DFD2C0] bg-[#FAF6F0] text-[#3E2723]"
                      }`}
                    >
                      Aditivo Contratual
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Observações Adicionais (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={contractNotes}
                    onChange={(e) => setContractNotes(e.target.value)}
                    placeholder="Condições combinadas, início da vigência, observações de adaptação..."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>

                <button
                  type="button"
                  disabled={
                    isPending || !selectedTutor || selectedTutor.dogs.length === 0
                  }
                  onClick={() => handleGenerateContract()}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
                >
                  <FileSignature className="h-4 w-4" />
                  {contractType === "ADDENDUM"
                    ? "Gerar Aditivo & Enviar para Assinatura"
                    : "Gerar Contrato Inicial & Enviar para Assinatura"}
                </button>
              </div>

              {/* Prévia do Cálculo Automático */}
              <div className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-4">
                <p className="mb-2 text-xs font-bold uppercase text-[#7C4A21]">
                  Prévia da Folha Única — {selectedTutor?.name ?? "Tutor"}
                </p>

                {!selectedTutor || selectedTutor.dogs.length === 0 ? (
                  <p className="text-xs text-[#6D4C41]">
                    Este tutor não possui cães ativos vinculados nesta filial.
                  </p>
                ) : feePreview ? (
                  <div className="space-y-2.5">
                    {feePreview.exemptFromServiceFees ? (
                      <div className="flex items-center gap-2 rounded-lg bg-[#FFF8E6] px-3 py-2 text-xs font-semibold text-[#8A5A00]">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        Benefício Sócio/Equipe: R$ 0,00
                      </div>
                    ) : null}

                    <div className="space-y-1.5">
                      {feePreview.items.map((item) => (
                        <div
                          key={item.dogId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#E6D9C8] bg-white px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#3E2723]">
                              {item.dogName}
                            </p>
                            <p className="text-[11px] text-[#6D4C41]">
                              {item.daysPerWeek > 0
                                ? `${item.daysPerWeek}x/sem (${item.weekdaysLabel})`
                                : "Sem dias fixos"}
                              {item.discountPercent > 0 &&
                              !feePreview.exemptFromServiceFees
                                ? ` • -${item.discountPercent}% irmãos`
                                : ""}
                            </p>
                          </div>
                          <span className="font-bold text-[#7C4A21]">
                            {feePreview.exemptFromServiceFees
                              ? "R$ 0,00"
                              : formatCurrencyBRL(item.finalAmount)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between border-t border-[#DFD2C0] pt-2 text-sm font-bold text-[#3E2723]">
                      <span>Mensalidade Consolidada</span>
                      <span className="text-[#7C4A21]">
                        {feePreview.exemptFromServiceFees
                          ? "R$ 0,00 (Benefício)"
                          : formatCurrencyBRL(feePreview.totalAmount)}
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </section>

        {/* ================================================================== */}
        {/* SEÇÃO 3: LISTA DE CONTRATOS & ADITIVOS                             */}
        {/* ================================================================== */}
        <section className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#3E2723]">
              <FileCheck2 className="h-4 w-4 text-[#7C4A21]" />
              Histórico de Contratos & Aditivos ({filteredContracts.length})
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar tutor ou título..."
                className="rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/70 px-3 py-1.5 text-xs text-[#3E2723]"
              />
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "ALL" | ContractStatus)
                }
                className="rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/70 px-3 py-1.5 text-xs text-[#3E2723]"
              >
                <option value="ALL">Todos os status</option>
                <option value="PENDING_SIGNATURE">Aguardando Assinatura</option>
                <option value="SIGNED">Assinados</option>
                <option value="CANCELED">Cancelados</option>
              </select>
            </div>
          </div>

          {filteredContracts.length === 0 ? (
            <p className="rounded-xl bg-[#FAF6F0] px-4 py-6 text-center text-sm text-[#6D4C41]">
              Nenhum contrato encontrado para os filtros selecionados.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredContracts.map((c) => {
                const badge = CONTRACT_STATUS_BADGES[c.status];
                return (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/50 p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${CONTRACT_TYPE_BADGES[c.type].className}`}
                        >
                          {CONTRACT_TYPE_BADGES[c.type].label}
                        </span>
                        <p className="text-sm font-bold text-[#3E2723]">
                          {c.title}
                        </p>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <p className="text-xs text-[#6D4C41]">
                        Tutor: <strong>{c.tutorName}</strong> •{" "}
                        {c.type === "HOTEL" ? "Hospedagem" : "Mensalidade"}:{" "}
                        <strong>{formatCurrencyBRL(c.monthlyAmount)}</strong> •
                        Emitido em {formatDateBR(c.createdAt)}
                      </p>

                      {c.status === "SIGNED" && c.signedAt ? (
                        <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                          Assinado em {formatDateBR(c.signedAt)} às{" "}
                          {formatTimeSP(c.signedAt)} • IP:{" "}
                          {c.signedIp || "Não registrado"}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setViewingContract(c)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                      >
                        <Printer className="h-3.5 w-3.5 text-[#7C4A21]" />
                        Visualizar / Imprimir PDF
                      </button>

                      {c.status === "PENDING_SIGNATURE" ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleCancelContract(c.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E5B8B2] bg-white px-3 py-1.5 text-xs font-semibold text-[#8E2A20] hover:bg-[#FDF3F2] disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancelar
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* MODAL TABELA DE PREÇOS */}
      {showPricingModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 print:hidden">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-[#3E2723]">
                <BadgeDollarSign className="h-5 w-5 text-[#7C4A21]" />
                Tabela de Preços — {branchName}
              </h3>
              <button
                type="button"
                onClick={() => setShowPricingModal(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePricing} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: "1x / sem", val: price1xWeek, set: setPrice1xWeek },
                  { label: "2x / sem", val: price2xWeek, set: setPrice2xWeek },
                  { label: "3x / sem", val: price3xWeek, set: setPrice3xWeek },
                  { label: "4x / sem", val: price4xWeek, set: setPrice4xWeek },
                  { label: "5x / sem", val: price5xWeek, set: setPrice5xWeek },
                ].map((f) => (
                  <div key={f.label}>
                    <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                      {f.label}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                    />
                  </div>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Dia Extra (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={extraDayPrice}
                    onChange={(e) => setExtraDayPrice(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Diária Hotel (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={defaultHotelDailyRate}
                    onChange={(e) => setDefaultHotelDailyRate(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Desconto 2º+ Cão (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    required
                    value={siblingDiscountPercent}
                    onChange={(e) => setSiblingDiscountPercent(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Bloco de Atraso (min)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={lateFeeBlockMinutes}
                    onChange={(e) => setLateFeeBlockMinutes(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Taxa por Bloco de Atraso (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={lateFeePerBlock}
                    onChange={(e) => setLateFeePerBlock(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setShowPricingModal(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Salvar Tabela"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL / PRINT VIEW DO CONTRATO */}
      {viewingContract ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E6D9C8] bg-white shadow-2xl print:max-h-none print:border-none print:shadow-none">
            <div className="flex items-center justify-between border-b border-[#E6D9C8] bg-[#FAF6F0] px-5 py-3.5 print:hidden">
              <div>
                <p className="text-xs font-bold uppercase text-[#7C4A21]">
                  {tenantName} • {branchName}
                </p>
                <h3 className="text-sm font-bold text-[#3E2723]">
                  {viewingContract.title}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir / Salvar PDF
                </button>
                <button
                  type="button"
                  onClick={() => setViewingContract(null)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white p-2 text-[#3E2723] hover:bg-[#FAF6F0]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 print:overflow-visible print:p-4">
              <div
                dangerouslySetInnerHTML={{
                  __html: sanitizeContractHtml(viewingContract.contentHtml),
                }}
              />

              {viewingContract.status === "SIGNED" && viewingContract.signedAt ? (
                <div className="mt-6 rounded-xl border-2 border-emerald-500 bg-emerald-50 p-4 text-xs text-emerald-950">
                  <p className="flex items-center gap-1.5 font-bold">
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                    SELO DE ASSINATURA DIGITAL PETFLOW
                  </p>
                  <p className="mt-1">
                    Assinado eletronicamente por{" "}
                    <strong>{viewingContract.tutorName}</strong> em{" "}
                    <strong>
                      {formatDateBR(viewingContract.signedAt)} às{" "}
                      {formatTimeSP(viewingContract.signedAt)}
                    </strong>{" "}
                    • Endereço IP:{" "}
                    <strong>
                      {viewingContract.signedIp || "Não identificado"}
                    </strong>
                  </p>
                </div>
              ) : (
                <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
                  Status: {CONTRACT_STATUS_BADGES[viewingContract.status].label}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
