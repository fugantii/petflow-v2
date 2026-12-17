"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bath,
  BedDouble,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Dog as DogIcon,
  Eye,
  EyeOff,
  FileCheck2,
  FileSignature,
  Plus,
  ShieldCheck,
  Sparkles,
  UserPlus,
  XCircle,
} from "lucide-react";
import type { ContractStatus, HotelReservationStatus } from "@prisma/client";
import {
  approveBathRequestAction,
  approveHotelReservationAction,
  rejectBathRequestAction,
  rejectHotelReservationAction,
} from "@/app/actions/order-actions";
import {
  NewBathAppointmentModal,
  type NewBathDogOption,
} from "@/components/bath/NewBathAppointmentModal";
import {
  NewHotelReservationModal,
  type HotelOccupancyRange,
  type HotelTutorOption,
} from "@/components/orders/new-hotel-reservation-modal";
import {
  HOTEL_RESERVATION_STATUS_LABELS,
  WEEKDAY_OPTIONS,
} from "@/lib/constants";
import {
  formatDateBR,
  getWeekdayFromDateString,
  normalizeTimeHHMM,
} from "@/lib/date";
import {
  calculateHotelStayBilling,
  formatHotelStaySummaryLabel,
} from "@/lib/hotel-pricing";

export type { HotelOccupancyRange, HotelTutorOption, NewBathDogOption };

export interface HotelOrderItem {
  id: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  tutorName: string;
  tutorPhone: string;
  exemptFromServiceFees: boolean;
  checkInDate: string;
  checkOutDate: string;
  expectedCheckInTime: string;
  expectedCheckOutTime: string;
  estimatedDays: number;
  estimatedExtraHours: number;
  dailyRate: number;
  extraHourRate: number;
  dailyCapApplied: boolean;
  status: HotelReservationStatus;
  notes: string | null;
  contract?: {
    id: string;
    status: ContractStatus;
  } | null;
}

export interface BathRequestItem {
  id: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  tutorName: string;
  tutorPhone: string;
  exemptFromServiceFees: boolean;
  scheduledDate: string;
  scheduledTime: string;
  serviceType: string;
  coatDetails: string | null;
  price: number;
}

export interface ReplacementOrderItem {
  id: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  tutorName: string;
  tutorPhone: string;
  requestedDate: string;
  tutorNote: string | null;
  sourceAbsenceDate: string;
  sourceAbsenceReason: string | null;
  predictedDaycareCount: number;
  maxDaycareCapacity: number;
}

export interface CoTutorOrderItem {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  relationship: string;
  dogNames: string[];
  tutorName: string;
  tutorPhone: string;
  cpfMasked: string | null;
  cpfConsentAt: string | null;
  tutorNote: string | null;
  createdAt: string;
}

interface OrdersClientProps {
  initialTab: "hotel" | "banhos" | "reposicoes" | "cotutores";
  initialOpenNewHotelModal?: boolean;
  hotelReservations: HotelOrderItem[];
  bathRequests: BathRequestItem[];
  replacementRequests?: ReplacementOrderItem[];
  coTutorRequests?: CoTutorOrderItem[];
  hotelTutorOptions?: HotelTutorOption[];
  activeHotelRanges?: HotelOccupancyRange[];
  bathDogOptions?: NewBathDogOption[];
  canManageOrders?: boolean;
  defaultHotelDailyRate?: number;
  hotelExtraHourRate?: number;
  hotelExtraHourToleranceMinutes?: number;
  maxHotelCapacity?: number;
}

const HOTEL_BADGE_CLASS: Record<HotelReservationStatus, string> = {
  PENDING: "bg-amber-500 text-white",
  CONFIRMED: "bg-emerald-600 text-white",
  CHECKED_IN: "bg-[#7C4A21] text-white",
  COMPLETED: "bg-emerald-100 text-emerald-900",
  CANCELED: "bg-stone-100 text-stone-600",
};

function formatCurrencyBR(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function OrdersClient({
  initialTab,
  initialOpenNewHotelModal = false,
  hotelReservations,
  bathRequests,
  replacementRequests = [],
  coTutorRequests = [],
  hotelTutorOptions = [],
  activeHotelRanges = [],
  bathDogOptions = [],
  canManageOrders = true,
  defaultHotelDailyRate = 140,
  hotelExtraHourRate = 25,
  hotelExtraHourToleranceMinutes = 15,
  maxHotelCapacity = 15,
}: OrdersClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"hotel" | "banhos" | "reposicoes" | "cotutores">(initialTab);
  const [coTutorRevealedCpfs, setCoTutorRevealedCpfs] = useState<Record<string, string>>({});
  const [rejectingCoTutorId, setRejectingCoTutorId] = useState<string | null>(null);
  const [coTutorRejectReason, setCoTutorRejectReason] = useState("");
  const [processingCoTutorId, setProcessingCoTutorId] = useState<string | null>(null);
  const [oneTimeCoTutorPassword, setOneTimeCoTutorPassword] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);
  const [hotelStatusFilter, setHotelStatusFilter] = useState<
    "ALL" | "PENDING" | "UPCOMING"
  >("ALL");
  const [showNewHotelModal, setShowNewHotelModal] = useState(
    initialOpenNewHotelModal
  );
  const [showNewBathModal, setShowNewBathModal] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [rejectingReplacementId, setRejectingReplacementId] = useState<
    string | null
  >(null);
  const [replacementRejectReason, setReplacementRejectReason] = useState("");
  const [processingReplacementId, setProcessingReplacementId] = useState<
    string | null
  >(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleRevealCoTutorRequestCpf(id: string) {
    if (coTutorRevealedCpfs[id]) {
      setCoTutorRevealedCpfs((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    const res = await fetch(`/api/co-tutor-requests/${id}/cpf`, {
      cache: "no-store",
    });
    const json = (await res.json()) as { cpf?: string; error?: string };
    if (!res.ok || !json.cpf) {
      setFeedback({
        type: "error",
        text: json.error ?? "Não foi possível revelar o CPF.",
      });
      return;
    }
    setCoTutorRevealedCpfs((prev) => ({ ...prev, [id]: json.cpf! }));
  }

  async function handleApproveCoTutor(req: CoTutorOrderItem) {
    setProcessingCoTutorId(req.id);
    setFeedback(null);
    setOneTimeCoTutorPassword(null);
    try {
      const res = await fetch(`/api/co-tutor-requests/${req.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = (await res.json()) as {
        message?: string;
        error?: string;
        oneTimeTempPassword?: string | null;
      };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Erro ao aprovar solicitação.",
        });
        return;
      }
      if (json.oneTimeTempPassword) {
        setOneTimeCoTutorPassword({
          name: req.fullName,
          email: req.email,
          password: json.oneTimeTempPassword,
        });
      }
      setFeedback({
        type: "success",
        text: json.message ?? "Co-tutor aprovado!",
      });
      window.dispatchEvent(new Event("petflow-alerts-refresh"));
      window.dispatchEvent(new Event("petflow:pending-orders"));
      router.refresh();
    } finally {
      setProcessingCoTutorId(null);
    }
  }

  async function handleRejectCoTutor(id: string) {
    if (!coTutorRejectReason.trim()) {
      setFeedback({
        type: "error",
        text: "Informe o motivo da recusa para o tutor.",
      });
      return;
    }
    setProcessingCoTutorId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/co-tutor-requests/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminNote: coTutorRejectReason.trim() }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Erro ao recusar solicitação.",
        });
        return;
      }
      setRejectingCoTutorId(null);
      setCoTutorRejectReason("");
      setFeedback({
        type: "success",
        text: json.message ?? "Solicitação recusada.",
      });
      window.dispatchEvent(new Event("petflow-alerts-refresh"));
      window.dispatchEvent(new Event("petflow:pending-orders"));
      router.refresh();
    } finally {
      setProcessingCoTutorId(null);
    }
  }

  const [rateOverrides, setRateOverrides] = useState<Record<string, string>>(
    () => {
      const initial: Record<string, string> = {};
      for (const r of hotelReservations) {
        if (r.status === "PENDING") {
          initial[r.id] = r.exemptFromServiceFees
            ? "0.00"
            : (r.dailyRate > 0 ? r.dailyRate : 120).toFixed(2);
        }
      }
      return initial;
    }
  );

  const [bathEdits, setBathEdits] = useState<
    Record<string, { time: string; price: string }>
  >(() => {
    const initial: Record<string, { time: string; price: string }> = {};
    for (const b of bathRequests) {
      initial[b.id] = {
        time: normalizeTimeHHMM(b.scheduledTime) ?? "10:00",
        price: b.exemptFromServiceFees
          ? "0.00"
          : (b.price > 0 ? b.price : 80).toFixed(2),
      };
    }
    return initial;
  });

  const pendingHotelCount = hotelReservations.filter(
    (r) => r.status === "PENDING"
  ).length;

  const filteredHotelReservations = useMemo(() => {
    if (hotelStatusFilter === "PENDING") {
      return hotelReservations.filter((r) => r.status === "PENDING");
    }
    if (hotelStatusFilter === "UPCOMING") {
      return hotelReservations.filter(
        (r) => r.status === "CONFIRMED" || r.status === "CHECKED_IN"
      );
    }
    return hotelReservations;
  }, [hotelReservations, hotelStatusFilter]);

  function runAction(fn: () => Promise<{ ok: boolean; message: string }>) {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        const nextCount = Math.max(
          0,
          pendingHotelCount + bathRequests.length + replacementRequests.length - 1
        );
        window.dispatchEvent(
          new CustomEvent("petflow:pending-orders", {
            detail: { count: nextCount },
          })
        );
        window.dispatchEvent(new Event("petflow-alerts-refresh"));
        router.refresh();
      }
    });
  }

  async function handleApproveReplacement(id: string) {
    setFeedback(null);
    setProcessingReplacementId(id);
    try {
      const res = await fetch(`/api/replacement-requests/${id}/approve`, {
        method: "POST",
      });
      const body = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !body.ok) {
        setFeedback({
          type: "error",
          text: body.error ?? "Não foi possível aprovar a reposição.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: body.message ?? "Reposição aprovada!",
      });
      const nextCount = Math.max(
        0,
        pendingHotelCount + bathRequests.length + replacementRequests.length - 1
      );
      window.dispatchEvent(
        new CustomEvent("petflow:pending-orders", {
          detail: { count: nextCount },
        })
      );
      window.dispatchEvent(new Event("petflow-alerts-refresh"));
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao aprovar reposição.",
      });
    } finally {
      setProcessingReplacementId(null);
    }
  }

  async function handleRejectReplacement(id: string) {
    if (replacementRejectReason.trim().length < 3) {
      setFeedback({
        type: "error",
        text: "Informe o motivo da recusa (mínimo 3 caracteres).",
      });
      return;
    }
    setFeedback(null);
    setProcessingReplacementId(id);
    try {
      const res = await fetch(`/api/replacement-requests/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminNote: replacementRejectReason.trim() }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !body.ok) {
        setFeedback({
          type: "error",
          text: body.error ?? "Não foi possível recusar a reposição.",
        });
        return;
      }
      setRejectingReplacementId(null);
      setReplacementRejectReason("");
      setFeedback({
        type: "success",
        text: body.message ?? "Reposição recusada.",
      });
      const nextCount = Math.max(
        0,
        pendingHotelCount + bathRequests.length + replacementRequests.length - 1
      );
      window.dispatchEvent(
        new CustomEvent("petflow:pending-orders", {
          detail: { count: nextCount },
        })
      );
      window.dispatchEvent(new Event("petflow-alerts-refresh"));
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao recusar reposição.",
      });
    } finally {
      setProcessingReplacementId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#3E2723]">
            Central de Pedidos da Creche
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Aprove reservas de Hotel e agendamentos de Banho enviados pelo Portal do Tutor.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#DFD2C0] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("hotel")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === "hotel"
                ? "bg-[#7C4A21] text-white"
                : "text-[#6D4C41] hover:bg-[#FAF6F0]"
            }`}
          >
            <BedDouble className="h-4 w-4" />
            Reservas de Hotel
            {pendingHotelCount > 0 ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  tab === "hotel"
                    ? "bg-white text-[#7C4A21]"
                    : "bg-amber-500 text-white"
                }`}
              >
                {pendingHotelCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setTab("banhos")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === "banhos"
                ? "bg-[#7C4A21] text-white"
                : "text-[#6D4C41] hover:bg-[#FAF6F0]"
            }`}
          >
            <Bath className="h-4 w-4" />
            Solicitações de Banho
            {bathRequests.length > 0 ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  tab === "banhos"
                    ? "bg-white text-[#7C4A21]"
                    : "bg-amber-500 text-white"
                }`}
              >
                {bathRequests.length}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setTab("reposicoes")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === "reposicoes"
                ? "bg-[#7C4A21] text-white"
                : "text-[#6D4C41] hover:bg-[#FAF6F0]"
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            Reposições
            {replacementRequests.length > 0 ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  tab === "reposicoes"
                    ? "bg-white text-[#7C4A21]"
                    : "bg-amber-500 text-white"
                }`}
              >
                {replacementRequests.length}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setTab("cotutores")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === "cotutores"
                ? "bg-[#7C4A21] text-white"
                : "text-[#6D4C41] hover:bg-[#FAF6F0]"
            }`}
          >
            <UserPlus className="h-4 w-4" />
            Co-tutores
            {coTutorRequests.length > 0 ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  tab === "cotutores"
                    ? "bg-white text-[#7C4A21]"
                    : "bg-amber-500 text-white"
                }`}
              >
                {coTutorRequests.length}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer underline"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {tab === "hotel" ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6D9C8] bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHotelStatusFilter("ALL")}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  hotelStatusFilter === "ALL"
                    ? "bg-[#7C4A21] text-white"
                    : "bg-[#FAF6F0] text-[#6D4C41] hover:bg-[#EFE6DA]"
                }`}
              >
                Todas ({hotelReservations.length})
              </button>
              <button
                type="button"
                onClick={() => setHotelStatusFilter("PENDING")}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  hotelStatusFilter === "PENDING"
                    ? "bg-[#7C4A21] text-white"
                    : "bg-[#FAF6F0] text-[#6D4C41] hover:bg-[#EFE6DA]"
                }`}
              >
                Pendentes ({pendingHotelCount})
              </button>
              <button
                type="button"
                onClick={() => setHotelStatusFilter("UPCOMING")}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  hotelStatusFilter === "UPCOMING"
                    ? "bg-[#7C4A21] text-white"
                    : "bg-[#FAF6F0] text-[#6D4C41] hover:bg-[#EFE6DA]"
                }`}
              >
                Confirmadas / Próximas (
                {
                  hotelReservations.filter(
                    (r) => r.status === "CONFIRMED" || r.status === "CHECKED_IN"
                  ).length
                }
                )
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowNewHotelModal(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#653B19]"
            >
              <Plus className="h-4 w-4" />
              Nova Reserva de Hotel
            </button>
          </div>

          {filteredHotelReservations.length === 0 ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-10 text-center">
              <BedDouble className="mx-auto h-10 w-10 text-[#8D6E63]" />
              <p className="mt-3 text-base font-semibold text-[#3E2723]">
                Nenhuma reserva de hotel encontrada neste filtro.
              </p>
            </div>
          ) : (
            filteredHotelReservations.map((res) => {
              const rateValue = Number(
                rateOverrides[res.id] ?? res.dailyRate
              );
              const effectiveDaily = res.exemptFromServiceFees
                ? 0
                : Number.isFinite(rateValue)
                  ? rateValue
                  : 0;
              const effectiveExtra = res.exemptFromServiceFees
                ? 0
                : res.status === "PENDING"
                  ? hotelExtraHourRate
                  : res.extraHourRate;

              const liveBilling = calculateHotelStayBilling({
                checkInDate: res.checkInDate,
                checkInTime: res.expectedCheckInTime,
                checkOutDate: res.checkOutDate,
                checkOutTime: res.expectedCheckOutTime,
                dailyRate: effectiveDaily,
                extraHourRate: effectiveExtra,
                toleranceMinutes: hotelExtraHourToleranceMinutes,
              });

              const estimatedDays = liveBilling.ok
                ? liveBilling.days
                : res.estimatedDays;
              const estimatedExtraHours = liveBilling.ok
                ? liveBilling.extraHours
                : res.estimatedExtraHours;
              const dailyCapApplied = liveBilling.ok
                ? liveBilling.dailyCapApplied
                : res.dailyCapApplied;
              const estimatedTotal = res.exemptFromServiceFees
                ? 0
                : liveBilling.ok
                  ? liveBilling.grandTotal
                  : effectiveDaily * estimatedDays +
                    effectiveExtra * estimatedExtraHours;
              const summaryLabel = formatHotelStaySummaryLabel(
                estimatedDays,
                estimatedExtraHours,
                dailyCapApplied
              );

              return (
                <div
                  key={res.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 shadow-xs ${
                    res.status === "PENDING"
                      ? "border-2 border-amber-400 bg-amber-50/70"
                      : "border-[#E6D9C8] bg-white"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <DogIcon className="h-4 w-4 text-[#7C4A21]" />
                      <h3 className="text-base font-bold text-[#3E2723]">
                        {res.dogName}
                      </h3>
                      <span className="text-xs text-[#6D4C41]">
                        ({res.dogBreed})
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${HOTEL_BADGE_CLASS[res.status]}`}
                      >
                        {HOTEL_RESERVATION_STATUS_LABELS[res.status] ??
                          res.status}
                      </span>
                      {res.exemptFromServiceFees ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5A00] border border-[#E6D9C8]">
                          <ShieldCheck className="h-3 w-3" />
                          Isento (Sócio/Equipe)
                        </span>
                      ) : null}
                      {res.contract ? (
                        <Link
                          href="/dashboard/contratos"
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition hover:opacity-85 ${
                            res.contract.status === "SIGNED"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                              : "border-amber-200 bg-amber-50 text-amber-900"
                          }`}
                        >
                          {res.contract.status === "SIGNED" ? (
                            <FileCheck2 className="h-3 w-3" />
                          ) : (
                            <FileSignature className="h-3 w-3" />
                          )}
                          {res.contract.status === "SIGNED"
                            ? "Contrato de Hotel Assinado"
                            : "Contrato de Hotel Pendente"}
                        </Link>
                      ) : null}
                    </div>

                    <p className="text-xs font-medium text-[#5D4037]">
                      Tutor: <strong>{res.tutorName}</strong> ({res.tutorPhone})
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#6D4C41]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#3E2723]">
                        <Calendar className="h-3.5 w-3.5 text-[#7C4A21]" />
                        Check-in: {formatDateBR(res.checkInDate)} às{" "}
                        {res.expectedCheckInTime} → Check-out:{" "}
                        {formatDateBR(res.checkOutDate)} às{" "}
                        {res.expectedCheckOutTime}
                      </span>
                      <span className="rounded-full border border-[#E6D9C8] bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-bold text-[#7C4A21]">
                        {summaryLabel}
                      </span>
                      <span>
                        • Estimado:{" "}
                        <strong className="text-[#7C4A21]">
                          {formatCurrencyBR(estimatedTotal)}
                        </strong>{" "}
                        ({formatCurrencyBR(effectiveDaily)}/dia •{" "}
                        {formatCurrencyBR(effectiveExtra)}/h extra)
                      </span>
                    </div>

                    {res.notes ? (
                      <p className="rounded-xl bg-[#FAF6F0] px-3 py-1.5 text-xs text-[#5D4037]">
                        Obs.: {res.notes}
                      </p>
                    ) : null}
                  </div>

                  {res.status === "PENDING" ? (
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold uppercase text-[#6D4C41]">
                          Diária (R$)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={res.exemptFromServiceFees}
                          value={
                            res.exemptFromServiceFees
                              ? "0.00"
                              : rateOverrides[res.id] ?? String(res.dailyRate)
                          }
                          onChange={(e) =>
                            setRateOverrides((prev) => ({
                              ...prev,
                              [res.id]: e.target.value,
                            }))
                          }
                          className="w-28 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723] disabled:opacity-60"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          runAction(() =>
                            approveHotelReservationAction({
                              reservationId: res.id,
                              dailyRate: res.exemptFromServiceFees
                                ? 0
                                : Number(
                                    rateOverrides[res.id] ?? res.dailyRate
                                  ),
                            })
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Aprovar Reserva
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          runAction(() => rejectHotelReservationAction(res.id))
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5B8B2] bg-white px-3.5 py-2 text-xs font-semibold text-[#8E2A20] hover:bg-[#FDF3F2] disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" />
                        Recusar
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </section>
      ) : tab === "banhos" ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6D9C8] bg-white px-5 py-4">
            <div>
              <h3 className="text-base font-bold text-[#3E2723]">
                Solicitações de Banho
              </h3>
              <p className="text-xs text-[#6D4C41]">
                Aprove pedidos do Portal do Tutor ou agende diretamente na fila do dia.{" "}
                <Link
                  href="/dashboard/banhos"
                  className="inline-flex items-center gap-1 font-semibold text-[#7C4A21] underline-offset-2 hover:underline"
                >
                  Ver agenda completa de banhos
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </p>
            </div>

            {canManageOrders ? (
              <button
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setShowNewBathModal(true);
                }}
                disabled={bathDogOptions.length === 0}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#653B19] disabled:opacity-50 sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                Agendar Banho
              </button>
            ) : null}
          </div>

          {bathRequests.length === 0 ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-10 text-center">
              <Bath className="mx-auto h-10 w-10 text-[#8D6E63]" />
              <p className="mt-3 text-base font-semibold text-[#3E2723]">
                Nenhuma solicitação de banho aguardando aprovação.
              </p>
            </div>
          ) : (
            bathRequests.map((req) => {
              const edit = bathEdits[req.id] ?? {
                time: "10:00",
                price: req.exemptFromServiceFees ? "0.00" : "80.00",
              };

              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-amber-400 bg-amber-50/70 p-5 shadow-xs"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Bath className="h-4 w-4 text-[#7C4A21]" />
                      <h3 className="text-base font-bold text-[#3E2723]">
                        {req.dogName}
                      </h3>
                      <span className="text-xs text-[#6D4C41]">
                        ({req.dogBreed})
                      </span>
                      <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900">
                        {req.serviceType}
                      </span>
                      {req.exemptFromServiceFees ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5A00] border border-[#E6D9C8]">
                          <ShieldCheck className="h-3 w-3" />
                          Isento (Sócio/Equipe)
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs font-medium text-[#5D4037]">
                      Tutor: <strong>{req.tutorName}</strong> ({req.tutorPhone}) •
                      Data desejada:{" "}
                      <strong>{formatDateBR(req.scheduledDate)}</strong>
                    </p>

                    {req.coatDetails ? (
                      <p className="rounded-xl bg-white px-3 py-1.5 text-xs text-[#5D4037] border border-[#E6D9C8]">
                        Pelagem / Obs.: {req.coatDetails}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-end gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-[#6D4C41]">
                        Horário *
                      </label>
                      <input
                        type="time"
                        value={edit.time}
                        onChange={(e) =>
                          setBathEdits((prev) => ({
                            ...prev,
                            [req.id]: { ...edit, time: e.target.value },
                          }))
                        }
                        className="rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase text-[#6D4C41]">
                        Valor (R$) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={req.exemptFromServiceFees}
                        value={req.exemptFromServiceFees ? "0.00" : edit.price}
                        onChange={(e) =>
                          setBathEdits((prev) => ({
                            ...prev,
                            [req.id]: { ...edit, price: e.target.value },
                          }))
                        }
                        className="w-28 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723] disabled:opacity-60"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        runAction(() =>
                          approveBathRequestAction({
                            bathId: req.id,
                            scheduledTime: edit.time,
                            price: req.exemptFromServiceFees
                              ? 0
                              : Number(edit.price),
                          })
                        )
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Aprovar & Agendar
                    </button>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        runAction(() => rejectBathRequestAction(req.id))
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5B8B2] bg-white px-3.5 py-2 text-xs font-semibold text-[#8E2A20] hover:bg-[#FDF3F2] disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Recusar
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      ) : (
        <section className="space-y-3">
          {replacementRequests.length === 0 ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-10 text-center">
              <Sparkles className="mx-auto h-10 w-10 text-[#8D6E63]" />
              <p className="mt-3 text-base font-semibold text-[#3E2723]">
                Nenhuma solicitação de reposição pendente.
              </p>
            </div>
          ) : (
            replacementRequests.map((req) => {
              const weekday = getWeekdayFromDateString(req.requestedDate);
              const weekdayLabel =
                weekday === 0
                  ? "Domingo"
                  : WEEKDAY_OPTIONS.find((w) => w.value === weekday)?.label ??
                    "";
              const isBusy = processingReplacementId === req.id;
              const isRejecting = rejectingReplacementId === req.id;

              return (
                <div
                  key={req.id}
                  className="space-y-3 rounded-2xl border-2 border-amber-400 bg-amber-50/60 p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <DogIcon className="h-4 w-4 text-[#7C4A21]" />
                        <h3 className="text-base font-bold text-[#3E2723]">
                          {req.dogName}
                        </h3>
                        <span className="text-xs text-[#6D4C41]">
                          ({req.dogBreed})
                        </span>
                        <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          Reposição Pendente
                        </span>
                      </div>

                      <p className="text-xs font-medium text-[#5D4037]">
                        Tutor: <strong>{req.tutorName}</strong> ({req.tutorPhone})
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#6D4C41]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#3E2723]">
                          <Calendar className="h-3.5 w-3.5 text-[#7C4A21]" />
                          Data solicitada: {formatDateBR(req.requestedDate)} ({weekdayLabel})
                        </span>
                        <span>
                          • Lotação prevista creche:{" "}
                          <strong
                            className={
                              req.predictedDaycareCount >= req.maxDaycareCapacity
                                ? "text-red-700"
                                : "text-[#7C4A21]"
                            }
                          >
                            {req.predictedDaycareCount}/{req.maxDaycareCapacity} cães
                          </strong>
                        </span>
                      </div>

                      <p className="text-xs text-[#6D4C41]">
                        Falta original: {formatDateBR(req.sourceAbsenceDate)}
                        {req.sourceAbsenceReason
                          ? ` • Motivo: "${req.sourceAbsenceReason}"`
                          : ""}
                      </p>

                      {req.tutorNote ? (
                        <p className="rounded-xl border border-[#E6D9C8] bg-white px-3 py-1.5 text-xs text-[#5D4037]">
                          Observação do tutor: {req.tutorNote}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApproveReplacement(req.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {isBusy ? "Processando..." : "Aprovar Reposição"}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingReplacementId(
                            isRejecting ? null : req.id
                          );
                          setReplacementRejectReason("");
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5B8B2] bg-white px-3.5 py-2 text-xs font-semibold text-[#8E2A20] hover:bg-[#FDF3F2] disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" />
                        Recusar
                      </button>
                    </div>
                  </div>

                  {isRejecting ? (
                    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[#E5B8B2] bg-white p-3">
                      <div className="min-w-[240px] flex-1">
                        <label className="mb-1 block text-[11px] font-semibold text-[#8E2A20]">
                          Motivo da recusa (será enviado ao tutor e o crédito será devolvido) *
                        </label>
                        <input
                          type="text"
                          value={replacementRejectReason}
                          onChange={(e) =>
                            setReplacementRejectReason(e.target.value)
                          }
                          placeholder="Ex.: Dia com lotação máxima, escolha outra data..."
                          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-xs text-[#3E2723] outline-none focus:border-[#7C4A21]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRejectReplacement(req.id)}
                        className="cursor-pointer rounded-xl bg-[#8E2A20] px-4 py-2 text-xs font-bold text-white hover:bg-[#701F17] disabled:opacity-50"
                      >
                        Confirmar Recusa
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </section>
      )}

      {tab === "cotutores" && (
        <section className="space-y-4">
          {oneTimeCoTutorPassword ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
              <p className="font-bold">
                Senha temporária gerada para {oneTimeCoTutorPassword.name} ({oneTimeCoTutorPassword.email}):
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-[#7C4A21]">
                {oneTimeCoTutorPassword.password}
              </p>
              <p className="mt-1 text-[11px]">
                Exibida uma única vez porque o envio automático de e-mail não está ativo ou falhou. Repasse com segurança ao co-tutor.
              </p>
            </div>
          ) : null}

          {coTutorRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFD2C0] bg-white p-8 text-center text-sm text-[#6D4C41]">
              Nenhuma solicitação de co-tutor aguardando aprovação.
            </div>
          ) : (
            coTutorRequests.map((req) => {
              const isBusy = processingCoTutorId === req.id;
              const isRejecting = rejectingCoTutorId === req.id;
              return (
                <div
                  key={req.id}
                  className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#3E2723]">
                          {req.fullName}
                        </h3>
                        <span className="rounded-full bg-[#EFE6DA] px-2.5 py-0.5 text-xs font-semibold text-[#7C4A21]">
                          {req.relationship}
                        </span>
                      </div>
                      <p className="text-xs text-[#6D4C41]">
                        Solicitado por: <strong>{req.tutorName}</strong> ({req.tutorPhone})
                      </p>
                      <p className="text-xs text-[#6D4C41]">
                        E-mail: {req.email} • Telefone: {req.phone}
                      </p>
                      <p className="text-xs text-[#6D4C41]">
                        Cães vinculados: <strong>{req.dogNames.join(", ")}</strong>
                      </p>
                      {req.cpfMasked ? (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <span className="rounded bg-[#FAF6F0] px-2 py-0.5 font-mono text-xs text-[#3E2723]">
                            CPF: {coTutorRevealedCpfs[req.id] ?? req.cpfMasked}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleRevealCoTutorRequestCpf(req.id)}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#7C4A21] hover:underline"
                          >
                            {coTutorRevealedCpfs[req.id] ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                Ocultar CPF
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                Revelar CPF
                              </>
                            )}
                          </button>
                        </div>
                      ) : null}
                      {req.cpfConsentAt ? (
                        <p className="text-[11px] text-[#6D4C41]">
                          Consentimento LGPD em {formatDateBR(req.cpfConsentAt)}
                        </p>
                      ) : null}
                      {req.tutorNote ? (
                        <p className="rounded-lg bg-[#FAF6F0] px-2.5 py-1.5 text-xs text-[#3E2723]">
                          Obs. do tutor: {req.tutorNote}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApproveCoTutor(req)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Aprovar e Liberar Acesso
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingCoTutorId(isRejecting ? null : req.id);
                          setCoTutorRejectReason("");
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5B8B2] bg-white px-4 py-2 text-xs font-semibold text-[#8E2A20] hover:bg-[#FDF3F2]"
                      >
                        <XCircle className="h-4 w-4" />
                        Recusar
                      </button>
                    </div>
                  </div>

                  {isRejecting ? (
                    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[#E5B8B2] bg-[#FAF6F0] p-3">
                      <div className="min-w-[240px] flex-1">
                        <label className="mb-1 block text-[11px] font-semibold text-[#8E2A20]">
                          Motivo da recusa (enviado ao tutor; dados de CPF serão descartados) *
                        </label>
                        <input
                          type="text"
                          value={coTutorRejectReason}
                          onChange={(e) => setCoTutorRejectReason(e.target.value)}
                          placeholder="Ex.: Necessário confirmar documento na recepção..."
                          className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs text-[#3E2723]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRejectCoTutor(req.id)}
                        className="cursor-pointer rounded-xl bg-[#8E2A20] px-4 py-2 text-xs font-bold text-white hover:bg-[#701F17] disabled:opacity-50"
                      >
                        Confirmar Recusa
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </section>
      )}

      <NewHotelReservationModal
        open={showNewHotelModal}
        onClose={() => setShowNewHotelModal(false)}
        onSuccess={(message) => {
          setShowNewHotelModal(false);
          setFeedback({ type: "success", text: message });
          window.dispatchEvent(new Event("petflow-alerts-refresh"));
          router.refresh();
        }}
        tutorOptions={hotelTutorOptions}
        activeHotelRanges={activeHotelRanges}
        defaultHotelDailyRate={defaultHotelDailyRate}
        hotelExtraHourRate={hotelExtraHourRate}
        hotelExtraHourToleranceMinutes={hotelExtraHourToleranceMinutes}
        maxHotelCapacity={maxHotelCapacity}
      />

      {canManageOrders ? (
        <NewBathAppointmentModal
          isOpen={showNewBathModal}
          onClose={() => setShowNewBathModal(false)}
          dogs={bathDogOptions}
          onSuccess={({ message }) => {
            setFeedback({ type: "success", text: message });
          }}
        />
      ) : null}
    </div>
  );
}
