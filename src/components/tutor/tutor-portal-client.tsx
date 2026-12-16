"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import {
  Bath,
  BedDouble,
  BookOpenText,
  CalendarDays,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Dog as DogIcon,
  FileCheck2,
  FileSignature,
  Lock,
  MapPin,
  MapPinCheck,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Syringe,
  Users,
  Utensils,
  X,
} from "lucide-react";
import type {
  BathStatus,
  ContractStatus,
  ContractType,
  HotelReservationStatus,
  LedgerCategory,
  LedgerStatus,
} from "@prisma/client";
import {
  confirmGateArrivalAction,
  requestBathFromTutorAction,
  requestHotelFromTutorAction,
  sendOnTheWayNoticeAction,
} from "@/app/actions/tutor-portal-actions";
import {
  TutorMessagesSection,
  type TutorAnnouncementItem,
  type TutorDirectChatItem,
} from "@/components/tutor/tutor-messages-section";
import {
  TutorStaysSection,
  type TutorHotelStayItem,
} from "@/components/tutor/tutor-stays-section";
import {
  BATH_SERVICE_OPTIONS,
  BATH_STATUS_LABELS,
  DOG_SIZE_LABELS,
  HOTEL_RESERVATION_STATUS_LABELS,
  MEAL_STATUS_LABELS,
  STOOL_STATUS_LABELS,
  WEEKDAY_OPTIONS,
} from "@/lib/constants";
import { formatDateBR, formatTimeSP } from "@/lib/date";
import { sanitizeContractHtml } from "@/lib/html-security";
import {
  calculateHaversineDistanceMeters,
  formatDistanceLabel,
} from "@/lib/geo";
import {
  formatCurrencyBRL,
  formatReferenceMonthLabel,
} from "@/lib/pricing";
import { useRouter } from "next/navigation";

export interface TutorDogCardData {
  id: string;
  name: string;
  breed: string;
  size: string;
  photoUrl: string | null;
  allergies: string | null;
  feedingInstructions: string | null;
  hasBreakfast: boolean;
  hasLunch: boolean;
  hasDinner: boolean;
  fixedWeekdays: number[];
  branchId: string;
  branchName: string;
  branchLatitude: number | null;
  branchLongitude: number | null;
  branchGeofenceRadiusMeters: number;
  todayStatus: "HOTEL" | "DAYCARE" | "CHECKED_OUT" | "HOME";
  todayDiary: {
    status: string;
    meals: { label: string; status: string | null }[];
    stoolStatus: string | null;
    behaviors: string[];
    diaryNotes: string | null;
    photoOfDayUrl: string | null;
  } | null;
  vaccines: {
    id: string;
    name: string;
    appliedAt: string;
    expiresAt: string;
    verifiedByVet: boolean;
    status: "VALID" | "EXPIRING" | "EXPIRED";
  }[];
}

export interface TutorActivePickupNotice {
  id: string;
  dogIds: string[];
  dogNames: string[];
  estimatedTime: string | null;
  arrivedAtGate: boolean;
  arrivedAtGateAt: string | null;
  viaGps: boolean;
  createdAt: string;
}

export interface TutorBathOrderSummary {
  id: string;
  dogName: string;
  scheduledDate: string;
  scheduledTime: string;
  serviceType: string;
  price: number;
  status: BathStatus;
}

export interface TutorHotelOrderSummary {
  id: string;
  dogName: string;
  checkInDate: string;
  checkOutDate: string;
  dailyRate: number;
  status: HotelReservationStatus;
  notes: string | null;
}

export interface TutorCoTutorSummary {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  email: string;
}

export interface TutorApprovedAdaptationItem {
  id: string;
  dogName: string;
  branchName: string;
  date: string;
  adaptationReport: string;
  approvedAt: string;
}

export interface TutorContractSummary {
  id: string;
  type: ContractType;
  title: string;
  contentHtml: string;
  monthlyAmount: number;
  status: ContractStatus;
  branchName: string;
  tutorName: string;
  signedAt: string | null;
  signedIp: string | null;
  createdAt: string;
}

export interface TutorLedgerSummary {
  id: string;
  category: LedgerCategory;
  description: string;
  amount: number;
  referenceMonth: string;
  status: LedgerStatus;
  dogName: string | null;
  paidAt: string | null;
  createdAt: string;
}

interface TutorPortalClientProps {
  todaySP: string;
  currentMonthSP: string;
  tenantName: string;
  requiresLgpdAcceptance: boolean;
  hasExemptBenefit: boolean;
  dogs: TutorDogCardData[];
  activePickupNotices: TutorActivePickupNotice[];
  hotelStays: TutorHotelStayItem[];
  recentBaths: TutorBathOrderSummary[];
  recentHotelReservations: TutorHotelOrderSummary[];
  coTutors: TutorCoTutorSummary[];
  approvedAdaptations: TutorApprovedAdaptationItem[];
  contracts: TutorContractSummary[];
  ledgerEntries: TutorLedgerSummary[];
  authorizedPickupsText: string | null;
  currentUserId: string;
  defaultTutorId: string | null;
  announcements: TutorAnnouncementItem[];
  directMessages: TutorDirectChatItem[];
  unreadMessagesCount?: number;
}

const LEDGER_CATEGORY_LABELS: Record<LedgerCategory, string> = {
  MONTHLY: "Mensalidade",
  EXTRA_DAY: "Dia Extra",
  HOTEL: "Hotel",
  BATH: "Banho & Tosa",
  STORE: "Loja / Produtos",
  LATE_FEE: "Taxa de Atraso",
  DISCOUNT: "Desconto",
};

const LEDGER_STATUS_META: Record<
  LedgerStatus,
  { label: string; className: string }
> = {
  OPEN: {
    label: "Em aberto",
    className: "bg-amber-100 text-amber-900",
  },
  PAID: {
    label: "Pago",
    className: "bg-emerald-100 text-emerald-900",
  },
  EXEMPT: {
    label: "Isento",
    className: "bg-[#FFF8E6] text-[#8A5A00]",
  },
  WAIVED: {
    label: "Dispensado",
    className: "bg-stone-100 text-stone-700",
  },
};

const ESTIMATED_OPTIONS = [
  "Em 20 min",
  "Em 30 min",
  "Em 45 min",
  "Em 1 hora",
] as const;

const DOG_TODAY_STATUS_META: Record<
  TutorDogCardData["todayStatus"],
  { label: string; className: string }
> = {
  HOTEL: {
    label: "No Hotel",
    className: "bg-amber-600 text-white",
  },
  DAYCARE: {
    label: "Na Creche",
    className: "bg-emerald-600 text-white",
  },
  CHECKED_OUT: {
    label: "Já foi embora",
    className: "bg-[#EFE6DA] text-[#5D3718]",
  },
  HOME: {
    label: "Em casa",
    className: "bg-[#FAF6F0] text-[#6D4C41] border border-[#E6D9C8]",
  },
};

export function TutorPortalClient({
  todaySP,
  currentMonthSP,
  tenantName,
  requiresLgpdAcceptance,
  hasExemptBenefit,
  dogs,
  activePickupNotices,
  hotelStays,
  recentBaths,
  recentHotelReservations,
  coTutors,
  approvedAdaptations,
  contracts,
  ledgerEntries,
  authorizedPickupsText,
  currentUserId,
  defaultTutorId,
  announcements,
  directMessages,
  unreadMessagesCount = 0,
}: TutorPortalClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const presentDogs = useMemo(
    () =>
      dogs.filter(
        (d) => d.todayStatus === "HOTEL" || d.todayStatus === "DAYCARE"
      ),
    [dogs]
  );

  const [selectedPickupDogIds, setSelectedPickupDogIds] = useState<string[]>(
    () => presentDogs.map((d) => d.id)
  );
  const [estimatedTime, setEstimatedTime] = useState<string>(
    ESTIMATED_OPTIONS[0]
  );

  const [lgpdAccepted, setLgpdAccepted] = useState(!requiresLgpdAcceptance);
  const [acceptingLgpd, setAcceptingLgpd] = useState(false);
  const [lgpdAcceptError, setLgpdAcceptError] = useState<string | null>(null);

  // Modal LGPD de Portaria GPS
  const [isLgpdModalOpen, setIsLgpdModalOpen] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsWarning, setGpsWarning] = useState<{
    distanceLabel: string;
    coords: { latitude: number; longitude: number };
  } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Formulário Pedir Banho
  const [bathDogId, setBathDogId] = useState(dogs[0]?.id ?? "");
  const [bathDate, setBathDate] = useState(todaySP);
  const [bathService, setBathService] = useState<string>(
    BATH_SERVICE_OPTIONS[0]
  );
  const [bathCoatDetails, setBathCoatDetails] = useState("");

  // Formulário Reservar Hotel (Multi-cães)
  const [hotelDogIds, setHotelDogIds] = useState<string[]>(() =>
    dogs.map((d) => d.id)
  );
  const [hotelCheckIn, setHotelCheckIn] = useState(todaySP);
  const [hotelCheckOut, setHotelCheckOut] = useState(todaySP);
  const [hotelNotes, setHotelNotes] = useState("");

  // Contratos & Assinatura Digital com IP
  const [activeContractModal, setActiveContractModal] =
    useState<TutorContractSummary | null>(null);
  const [contractAccepted, setContractAccepted] = useState(false);
  const [signingContract, setSigningContract] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);

  const pendingContracts = useMemo(
    () => contracts.filter((c) => c.status === "PENDING_SIGNATURE"),
    [contracts]
  );

  const currentMonthFinance = useMemo(() => {
    const entries = ledgerEntries.filter(
      (e) => e.referenceMonth === currentMonthSP
    );
    const openTotal = entries
      .filter((e) => e.status === "OPEN")
      .reduce((acc, e) => acc + e.amount, 0);
    const paidTotal = entries
      .filter((e) => e.status === "PAID")
      .reduce((acc, e) => acc + e.amount, 0);
    const exemptCount = entries.filter(
      (e) => e.status === "EXEMPT" || e.status === "WAIVED"
    ).length;
    return { openTotal, paidTotal, exemptCount };
  }, [ledgerEntries, currentMonthSP]);

  function openContractModal(contract: TutorContractSummary) {
    setActiveContractModal(contract);
    setContractAccepted(false);
    setSignError(null);
  }

  async function handleSignContract() {
    if (!activeContractModal || !contractAccepted) return;
    setSigningContract(true);
    setSignError(null);

    try {
      const res = await fetch(
        `/api/tutor/contracts/${activeContractModal.id}/sign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accepted: true }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setSignError(data?.error || "Não foi possível assinar o contrato.");
        setSigningContract(false);
        return;
      }

      setActiveContractModal({
        ...activeContractModal,
        status: "SIGNED",
        signedAt: data.signedAt,
        signedIp: data.signedIp,
      });
      setFeedback({
        type: "success",
        text: data.message || "Documento assinado digitalmente com sucesso!",
      });
      setSigningContract(false);
      router.refresh();
    } catch {
      setSignError("Erro de conexão ao registrar assinatura digital.");
      setSigningContract(false);
    }
  }

  function togglePickupDog(id: string) {
    setSelectedPickupDogIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleHotelDog(id: string) {
    setHotelDogIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleSendOnTheWay() {
    if (selectedPickupDogIds.length === 0) {
      setFeedback({
        type: "error",
        text: "Selecione pelo menos um cão presente para avisar a retirada.",
      });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await sendOnTheWayNoticeAction({
        dogIds: selectedPickupDogIds,
        estimatedTime,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  function openGateModal() {
    if (selectedPickupDogIds.length === 0) {
      setFeedback({
        type: "error",
        text: "Selecione pelo menos um cão presente para avisar a portaria.",
      });
      return;
    }
    setGpsWarning(null);
    setGpsError(null);
    setIsLgpdModalOpen(true);
  }

  async function handleAcceptLgpd() {
    setAcceptingLgpd(true);
    setLgpdAcceptError(null);
    try {
      const response = await fetch("/api/user/accept-lgpd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accepted: true }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) {
        setLgpdAcceptError(
          data.error ?? "Não foi possível registrar seu aceite agora."
        );
        return;
      }
      setLgpdAccepted(true);
      router.refresh();
    } catch {
      setLgpdAcceptError("Falha de conexão ao registrar aceite. Tente novamente.");
    } finally {
      setAcceptingLgpd(false);
    }
  }

  function submitGateArrival(
    viaGps: boolean,
    coords?: { latitude: number; longitude: number } | null
  ) {
    setFeedback(null);
    startTransition(async () => {
      const res = await confirmGateArrivalAction({
        dogIds: selectedPickupDogIds,
        viaGps,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
      });
      setIsLgpdModalOpen(false);
      setGpsWarning(null);
      setGpsError(null);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  function handleConfirmWithGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError(
        "Seu navegador não suporta GPS. Use o botão 'Confirmar Manualmente sem GPS'."
      );
      return;
    }

    setGpsLoading(true);
    setGpsError(null);
    setGpsWarning(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const coords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };

        const firstSelected = presentDogs.find((d) =>
          selectedPickupDogIds.includes(d.id)
        );
        if (
          firstSelected?.branchLatitude != null &&
          firstSelected?.branchLongitude != null
        ) {
          const dist = calculateHaversineDistanceMeters(
            coords.latitude,
            coords.longitude,
            firstSelected.branchLatitude,
            firstSelected.branchLongitude
          );
          const radiusMeters = firstSelected.branchGeofenceRadiusMeters ?? 200;
          if (dist > radiusMeters) {
            setGpsWarning({
              distanceLabel: formatDistanceLabel(dist),
              coords,
            });
            return;
          }
        }

        submitGateArrival(true, coords);
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === 1
            ? "Permissão de localização recusada. Você pode confirmar manualmente sem GPS logo abaixo."
            : "Não foi possível obter sua localização agora. Você pode confirmar manualmente sem GPS."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleRequestBath(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await requestBathFromTutorAction({
        dogId: bathDogId,
        scheduledDate: bathDate,
        serviceType: bathService,
        coatDetails: bathCoatDetails,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setBathCoatDetails("");
        router.refresh();
      }
    });
  }

  function handleRequestHotel(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await requestHotelFromTutorAction({
        dogIds: hotelDogIds,
        checkInDate: hotelCheckIn,
        checkOutDate: hotelCheckOut,
        notes: hotelNotes,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setHotelNotes("");
        router.refresh();
      }
    });
  }

  const dogsWithDiaryToday = useMemo(
    () => dogs.filter((d) => d.todayDiary !== null),
    [dogs]
  );

  return (
    <>
      <div className={`space-y-8 ${activeContractModal ? "print:hidden" : ""}`}>
        {pendingContracts.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[#7C4A21] bg-[#FFF8EE] p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                <FileSignature className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#3E2723]">
                  Você tem um Contrato/Aditivo aguardando sua assinatura digital
                </p>
                <p className="text-xs text-[#6D4C41]">
                  {pendingContracts[0].title} • Mensalidade:{" "}
                  <strong>
                    {formatCurrencyBRL(pendingContracts[0].monthlyAmount)}
                  </strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openContractModal(pendingContracts[0])}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#653B19] sm:text-sm"
            >
              <FileSignature className="h-4 w-4" />
              Ler e Assinar
            </button>
          </div>
        ) : null}

        {hasExemptBenefit ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#E6D9C8] bg-[#FFF8E6] px-4 py-3 text-sm font-medium text-[#8A5A00]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          Benefício Sócio/Equipe ativo: seus cães possuem isenção de cobrança (Custo Zero) para Creche, Hotel e Banho.
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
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

      {/* ==================================================================== */}
      {/* BLOCO 1: STATUS DE HOJE & AVISO DE PORTARIA (AGRUPAMENTO + GPS LGPD) */}
      {/* ==================================================================== */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-[#3E2723]">
            Status de Hoje & Meus Cães ({dogs.length})
          </h2>
        </div>

        {/* Card de Retirada / Portaria (quando >= 1 cão está PRESENT) */}
        {presentDogs.length > 0 ? (
          <div className="rounded-2xl border-2 border-[#7C4A21] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6F0] px-3 py-1 text-xs font-bold text-[#7C4A21]">
                  <Car className="h-3.5 w-3.5" />
                  Retirada / Portaria Expressa
                </span>
                <h3 className="mt-2 text-lg font-bold text-[#3E2723]">
                  Vai buscar hoje? Avise a equipe com 1 toque
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  Selecione os cães que irá retirar juntos para agilizar a entrega na portaria.
                </p>
              </div>
            </div>

            {/* Avisos ativos enviados hoje */}
            {activePickupNotices.length > 0 ? (
              <div className="mt-4 space-y-2">
                {activePickupNotices.map((notice) => {
                  const names = notice.dogNames.join(" + ");
                  if (notice.arrivedAtGate) {
                    return (
                      <div
                        key={notice.id}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950"
                      >
                        <MapPinCheck className="h-5 w-5 shrink-0 text-emerald-700" />
                        <span>
                          Portaria avisada às{" "}
                          <strong>{formatTimeSP(notice.arrivedAtGateAt)}</strong>!
                          Nossa equipe já está preparando{" "}
                          <strong>{names}</strong>.
                        </span>
                        {notice.viaGps ? (
                          <span className="rounded-full bg-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-950">
                            Confirmado via GPS
                          </span>
                        ) : null}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={notice.id}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-950"
                    >
                      <Clock className="h-4 w-4 shrink-0 text-sky-700" />
                      <span>
                        Aviso enviado ({notice.estimatedTime || "A caminho"}) para
                        retirar <strong>{names}</strong>. Quando chegar, toque em{" "}
                        <strong>&quot;Cheguei na Portaria&quot;</strong>.
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {/* Seleção de irmãos presentes */}
            <div className="mt-4 flex flex-wrap gap-2">
              {presentDogs.map((dog) => {
                const checked = selectedPickupDogIds.includes(dog.id);
                return (
                  <label
                    key={dog.id}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                      checked
                        ? "border-[#7C4A21] bg-[#FAF6F0] text-[#3E2723]"
                        : "border-[#DFD2C0] bg-white text-[#6D4C41]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePickupDog(dog.id)}
                      className="h-4 w-4 accent-[#7C4A21]"
                    />
                    <span>{dog.name}</span>
                    <span className="text-[11px] font-medium text-[#7C4A21]">
                      ({dog.todayStatus === "HOTEL" ? "Hotel" : "Creche"})
                    </span>
                  </label>
                );
              })}
            </div>

            {/* Ações: Estou indo buscar + Cheguei na Portaria */}
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#EFE6DA] pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={estimatedTime}
                  onChange={(e) => setEstimatedTime(e.target.value)}
                  className="rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2.5 text-xs font-semibold text-[#3E2723] sm:text-sm"
                >
                  {ESTIMATED_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isPending || selectedPickupDogIds.length === 0}
                  onClick={handleSendOnTheWay}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#7C4A21] bg-[#FAF6F0] px-4 py-2.5 text-xs font-bold text-[#7C4A21] transition hover:bg-[#EFE6DA] disabled:opacity-50 sm:text-sm"
                >
                  <Car className="h-4 w-4" />
                  Estou indo buscar
                </button>
              </div>

              <button
                type="button"
                disabled={isPending || selectedPickupDogIds.length === 0}
                onClick={openGateModal}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50 sm:text-sm"
              >
                <MapPinCheck className="h-4 w-4" />
                Cheguei na Portaria
              </button>
            </div>
          </div>
        ) : null}

        {dogs.length === 0 ? (
          <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 text-center">
            <DogIcon className="mx-auto h-10 w-10 text-[#8D6E63]" />
            <h3 className="mt-3 text-base font-semibold text-[#3E2723]">
              Nenhum cão vinculado ainda
            </h3>
            <p className="mt-1 text-sm text-[#6D4C41]">
              Entre em contato com a recepção da creche para vincular seus cães ao seu perfil.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {dogs.map((dog) => {
              const statusMeta = DOG_TODAY_STATUS_META[dog.todayStatus];
              const weekdayLabels = dog.fixedWeekdays
                .map(
                  (d) =>
                    WEEKDAY_OPTIONS.find((w) => w.value === d)?.short ??
                    String(d)
                )
                .join(", ");
              const meals = [
                dog.hasBreakfast ? "Café" : null,
                dog.hasLunch ? "Almoço" : null,
                dog.hasDinner ? "Jantar" : null,
              ].filter(Boolean);

              return (
                <div
                  key={dog.id}
                  className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
                >
                  <div className="flex items-start gap-4">
                    {dog.photoUrl ? (
                      <Image
                        src={dog.photoUrl}
                        alt={dog.name}
                        width={64}
                        height={64}
                        unoptimized
                        className="h-16 w-16 shrink-0 rounded-full border border-[#E6D9C8] object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#E6D9C8] bg-[#FAF6F0] text-[#7C4A21]">
                        <DogIcon className="h-7 w-7" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold text-[#3E2723]">
                            {dog.name}
                          </h3>
                          <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-medium text-[#7C4A21]">
                            {DOG_SIZE_LABELS[dog.size] ?? dog.size}
                          </span>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <p className="text-sm text-[#6D4C41]">
                        {dog.breed} • {dog.branchName}
                      </p>
                      {weekdayLabels ? (
                        <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#6D4C41]">
                          <CalendarDays className="h-3.5 w-3.5 text-[#7C4A21]" />
                          Dias fixos: {weekdayLabels}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {dog.allergies ? (
                    <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FDF3F2] px-3 py-2 text-xs font-medium text-[#8E2A20]">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      Alergias: {dog.allergies}
                    </div>
                  ) : null}

                  <div className="mt-3 rounded-xl bg-[#FAF6F0] p-3 text-xs text-[#6D4C41]">
                    <p className="flex items-center gap-1.5 font-semibold text-[#3E2723]">
                      <Utensils className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Rotina de Refeições:{" "}
                      {meals.length > 0
                        ? meals.join(" • ")
                        : "Sem refeições cadastradas"}
                    </p>
                    {dog.feedingInstructions ? (
                      <p className="mt-1">{dog.feedingInstructions}</p>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ==================================================================== */}
      {/* BLOCO 2: DIÁRIO DE HOJE DO CÃO (LIMPO — NUNCA EXIBE N/A)             */}
      {/* ==================================================================== */}
      {dogsWithDiaryToday.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <BookOpenText className="h-5 w-5 text-[#7C4A21]" />
            <h2 className="text-xl font-semibold text-[#3E2723]">
              Diário de Hoje ({dogsWithDiaryToday.length})
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {dogsWithDiaryToday.map((dog) => {
              const diary = dog.todayDiary!;
              return (
                <div
                  key={dog.id}
                  className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#3E2723]">
                      {dog.name}
                    </h3>
                    <span className="rounded-full border border-[#E6D9C8] bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#7C4A21]">
                      {diary.status === "PRESENT"
                        ? "Na unidade agora"
                        : "Saída registrada"}
                    </span>
                  </div>

                  {diary.photoOfDayUrl ? (
                    <div className="overflow-hidden rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={diary.photoOfDayUrl}
                        alt={`Foto do dia de ${dog.name}`}
                        className="mx-auto max-h-56 w-auto rounded-lg object-contain"
                      />
                    </div>
                  ) : null}

                  {diary.meals.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {diary.meals.map((m) => (
                        <span
                          key={m.label}
                          className="rounded-lg border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-1 text-xs font-medium text-[#3E2723]"
                        >
                          <strong>{m.label}:</strong>{" "}
                          {m.status
                            ? MEAL_STATUS_LABELS[m.status] ?? m.status
                            : "Aguardando registro"}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {diary.stoolStatus ? (
                    <p className="text-xs text-[#3E2723]">
                      <strong>Fezes:</strong>{" "}
                      {STOOL_STATUS_LABELS[diary.stoolStatus] ??
                        diary.stoolStatus}
                    </p>
                  ) : null}

                  {diary.behaviors.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {diary.behaviors.map((b) => (
                        <span
                          key={b}
                          className="rounded-full bg-[#EFE6DA] px-2.5 py-0.5 text-xs font-medium text-[#5D3718]"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {diary.diaryNotes ? (
                    <p className="rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3 py-2 text-xs text-[#3E2723]">
                      {diary.diaryNotes}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* ==================================================================== */}
      {/* BLOCO 3: SOLICITAR BANHO & RESERVAR HOTEL (MULTI-CÃES) + PEDIDOS     */}
      {/* ==================================================================== */}
      {dogs.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#7C4A21]" />
            <h2 className="text-xl font-semibold text-[#3E2723]">
              Solicitar Banho & Reservar Hotel
            </h2>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Pedir Banho */}
            <form
              onSubmit={handleRequestBath}
              className="space-y-4 rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
                  <Bath className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#3E2723]">
                    Pedir Banho
                  </h3>
                  <p className="text-xs text-[#6D4C41]">
                    Solicite um horário; a equipe confirmará na agenda.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Cão *
                  </label>
                  <select
                    required
                    value={bathDogId}
                    onChange={(e) => setBathDogId(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    {dogs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Data Desejada *
                  </label>
                  <input
                    type="date"
                    required
                    min={todaySP}
                    value={bathDate}
                    onChange={(e) => setBathDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Tipo de Banho / Serviço *
                </label>
                <select
                  required
                  value={bathService}
                  onChange={(e) => setBathService(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                >
                  {BATH_SERVICE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Observações de Pelagem
                </label>
                <textarea
                  rows={2}
                  value={bathCoatDetails}
                  onChange={(e) => setBathCoatDetails(e.target.value)}
                  placeholder="Ex.: cuidado com as orelhas, usar shampoo próprio da mochila..."
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
              >
                <Bath className="h-4 w-4" />
                Enviar Pedido de Banho
              </button>
            </form>

            {/* Reservar Hotel (Multi-Cães) */}
            <form
              onSubmit={handleRequestHotel}
              className="space-y-4 rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <BedDouble className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#3E2723]">
                    Reservar Hotel
                  </h3>
                  <p className="text-xs text-[#6D4C41]">
                    Marque 1 ou mais cães para hospedagem nas mesmas datas.
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Cães para Hospedar *
                </label>
                <div className="flex flex-wrap gap-2">
                  {dogs.map((d) => {
                    const checked = hotelDogIds.includes(d.id);
                    return (
                      <label
                        key={d.id}
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          checked
                            ? "border-[#7C4A21] bg-[#FAF6F0] text-[#3E2723]"
                            : "border-[#DFD2C0] bg-white text-[#6D4C41]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleHotelDog(d.id)}
                          className="h-3.5 w-3.5 accent-[#7C4A21]"
                        />
                        {d.name}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Data de Entrada *
                  </label>
                  <input
                    type="date"
                    required
                    min={todaySP}
                    value={hotelCheckIn}
                    onChange={(e) => {
                      setHotelCheckIn(e.target.value);
                      if (hotelCheckOut < e.target.value) {
                        setHotelCheckOut(e.target.value);
                      }
                    }}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Data de Saída *
                  </label>
                  <input
                    type="date"
                    required
                    min={hotelCheckIn || todaySP}
                    value={hotelCheckOut}
                    onChange={(e) => setHotelCheckOut(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Observações da Hospedagem
                </label>
                <textarea
                  rows={2}
                  value={hotelNotes}
                  onChange={(e) => setHotelNotes(e.target.value)}
                  placeholder="Ex.: dormem juntos, horário aproximado de chegada..."
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <button
                type="submit"
                disabled={isPending || hotelDogIds.length === 0}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-800 disabled:opacity-50"
              >
                <BedDouble className="h-4 w-4" />
                Solicitar Reserva de Hotel
              </button>
            </form>
          </div>

          {/* Lista do status dos pedidos recentes */}
          {recentBaths.length > 0 || recentHotelReservations.length > 0 ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-base font-bold text-[#3E2723]">
                Status dos Pedidos Recentes
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {recentHotelReservations.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#3E2723]">
                        Hotel • {r.dogName}
                      </p>
                      <p className="text-[#6D4C41]">
                        {formatDateBR(r.checkInDate)} →{" "}
                        {formatDateBR(r.checkOutDate)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#7C4A21] border border-[#E6D9C8]">
                      {HOTEL_RESERVATION_STATUS_LABELS[r.status] ?? r.status}
                    </span>
                  </div>
                ))}

                {recentBaths.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#3E2723]">
                        Banho • {b.dogName}
                      </p>
                      <p className="text-[#6D4C41]">
                        {b.serviceType} • {formatDateBR(b.scheduledDate)} (
                        {b.scheduledTime})
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#7C4A21] border border-[#E6D9C8]">
                      {BATH_STATUS_LABELS[b.status] ?? b.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* ==================================================================== */}
      {/* BLOCO 4: ESTADIAS DE HOTEL + CARTEIRA DE VACINAS + CO-TUTORES        */}
      {/* ==================================================================== */}
      <TutorStaysSection stays={hotelStays} />

      {/* ==================================================================== */}
      {/* BLOCO 5: RELATÓRIOS DE ADAPTAÇÃO APROVADOS                           */}
      {/* ==================================================================== */}
      {approvedAdaptations.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#7C4A21]" />
            <h2 className="text-xl font-semibold text-[#3E2723]">
              Relatórios de Adaptação Aprovados ({approvedAdaptations.length})
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {approvedAdaptations.map((item) => (
              <div
                key={item.id}
                className="space-y-2.5 rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#3E2723]">
                      {item.dogName}
                    </h3>
                    <p className="text-xs text-[#6D4C41]">
                      {item.branchName} • Avaliação em {formatDateBR(item.date)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                    <CheckCircle2 className="h-3 w-3" />
                    Aprovado pela Unidade
                  </span>
                </div>
                <p className="rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] p-3 text-xs leading-relaxed text-[#3E2723]">
                  {item.adaptationReport}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* ==================================================================== */}
      {/* BLOCO 6: FINANCEIRO & CONTRATOS                                      */}
      {/* ==================================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-[#7C4A21]" />
            <h2 className="text-xl font-semibold text-[#3E2723]">
              Financeiro & Contratos
            </h2>
          </div>
          <span className="rounded-full border border-[#E6D9C8] bg-white px-3 py-1 text-xs font-semibold text-[#6D4C41]">
            Competência atual: {formatReferenceMonthLabel(currentMonthSP)}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase text-[#6D4C41]">
              Em Aberto ({formatReferenceMonthLabel(currentMonthSP)})
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-800">
              {formatCurrencyBRL(currentMonthFinance.openTotal)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase text-[#6D4C41]">
              Pago no Mês
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-800">
              {formatCurrencyBRL(currentMonthFinance.paidTotal)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase text-[#6D4C41]">
              Lançamentos Isentos
            </p>
            <p className="mt-1 text-2xl font-bold text-[#7C4A21]">
              {hasExemptBenefit
                ? "Benefício Ativo"
                : `${currentMonthFinance.exemptCount} item(ns)`}
            </p>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Extrato Financeiro */}
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs">
            <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-[#3E2723]">
              <CreditCard className="h-4 w-4 text-[#7C4A21]" />
              Extrato de Lançamentos ({ledgerEntries.length})
            </h3>
            {ledgerEntries.length === 0 ? (
              <p className="rounded-xl bg-[#FAF6F0] px-4 py-4 text-xs text-[#6D4C41]">
                Nenhum lançamento financeiro registrado até o momento.
              </p>
            ) : (
              <div className="space-y-2">
                {ledgerEntries.map((entry) => {
                  const statusMeta = LEDGER_STATUS_META[entry.status];
                  return (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/60 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#3E2723]">
                          {entry.description}
                        </p>
                        <p className="text-[11px] text-[#6D4C41]">
                          {LEDGER_CATEGORY_LABELS[entry.category]} • Ref.{" "}
                          {formatReferenceMonthLabel(entry.referenceMonth)}
                          {entry.dogName ? ` • ${entry.dogName}` : ""}
                          {entry.paidAt
                            ? ` • Pago em ${formatDateBR(entry.paidAt)}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#3E2723]">
                          {formatCurrencyBRL(entry.amount)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Contratos & Aditivos */}
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs">
            <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-[#3E2723]">
              <FileCheck2 className="h-4 w-4 text-[#7C4A21]" />
              Contratos & Aditivos ({contracts.length})
            </h3>
            {contracts.length === 0 ? (
              <p className="rounded-xl bg-[#FAF6F0] px-4 py-4 text-xs text-[#6D4C41]">
                Nenhum contrato disponível no momento.
              </p>
            ) : (
              <div className="space-y-2.5">
                {contracts.map((c) => (
                  <div
                    key={c.id}
                    className="space-y-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/60 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#3E2723]">{c.title}</p>
                        <p className="text-[11px] text-[#6D4C41]">
                          {c.branchName} • Valor mensal:{" "}
                          <strong>{formatCurrencyBRL(c.monthlyAmount)}</strong>
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          c.status === "SIGNED"
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {c.status === "SIGNED"
                          ? "Assinado"
                          : "Aguardando Assinatura"}
                      </span>
                    </div>

                    {c.status === "SIGNED" && c.signedAt ? (
                      <p className="text-[11px] font-medium text-emerald-800">
                        Assinado em {formatDateBR(c.signedAt)} às{" "}
                        {formatTimeSP(c.signedAt)} • IP:{" "}
                        {c.signedIp || "Registrado"}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap justify-end gap-2">
                      {c.status === "PENDING_SIGNATURE" ? (
                        <button
                          type="button"
                          onClick={() => openContractModal(c)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
                        >
                          <FileSignature className="h-3.5 w-3.5" />
                          Ler e Assinar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openContractModal(c)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                        >
                          <Printer className="h-3.5 w-3.5 text-[#7C4A21]" />
                          Imprimir / Salvar PDF
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {dogs.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Syringe className="h-5 w-5 text-[#7C4A21]" />
            <h2 className="text-xl font-semibold text-[#3E2723]">
              Carteira de Vacinas & Co-tutores Autorizados
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {dogs.map((dog) => (
              <div
                key={`vac-${dog.id}`}
                className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs"
              >
                <h3 className="text-base font-bold text-[#3E2723]">
                  Vacinas — {dog.name} ({dog.vaccines.length})
                </h3>
                {dog.vaccines.length === 0 ? (
                  <p className="mt-2 text-xs text-[#8D6E63]">
                    Nenhuma vacina registrada ainda.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {dog.vaccines.map((v) => (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/70 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#3E2723]">
                            {v.name}
                          </p>
                          <p className="text-[11px] text-[#6D4C41]">
                            Aplicada: {formatDateBR(v.appliedAt)} • Validade:{" "}
                            {formatDateBR(v.expiresAt)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              v.status === "EXPIRED"
                                ? "bg-red-100 text-red-800"
                                : v.status === "EXPIRING"
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {v.status === "EXPIRED"
                              ? "Vencida"
                              : v.status === "EXPIRING"
                                ? "Vencendo"
                                : "Em dia"}
                          </span>
                          {v.verifiedByVet ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3EE] px-2 py-0.5 text-[11px] font-semibold text-[#1E6B52]">
                              <CheckCircle2 className="h-3 w-3" />
                              Vet OK
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-[#7C4A21]" />
              <h3 className="text-base font-bold text-[#3E2723]">
                Co-tutores & Pessoas Autorizadas para Retirada
              </h3>
            </div>

            {coTutors.length === 0 && !authorizedPickupsText ? (
              <p className="text-xs text-[#8D6E63]">
                Nenhum co-tutor ou pessoa autorizada adicional cadastrada. Solicite à recepção caso deseje cadastrar.
              </p>
            ) : (
              <div className="space-y-3">
                {coTutors.length > 0 ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {coTutors.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3.5 py-2.5 text-xs"
                      >
                        <p className="font-bold text-[#3E2723]">
                          {c.name}{" "}
                          <span className="font-normal text-[#7C4A21]">
                            ({c.relationship})
                          </span>
                        </p>
                        <p className="mt-0.5 text-[#6D4C41]">
                          {c.phone} • {c.email}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}

                {authorizedPickupsText ? (
                  <div className="rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3.5 py-2.5 text-xs text-[#3E2723]">
                    <strong>Outros autorizados na ficha:</strong>{" "}
                    {authorizedPickupsText}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>
      ) : null}

      <TutorMessagesSection
        currentUserId={currentUserId}
        defaultTutorId={defaultTutorId}
        announcements={announcements}
        directMessages={directMessages}
        unreadMessagesCount={unreadMessagesCount}
      />

      {/* ==================================================================== */}
      {/* MODAL TRANSPARENTE DE PRIVACIDADE (LGPD) — CHEGUEI NA PORTARIA       */}
      {/* ==================================================================== */}
      {isLgpdModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                    Portaria Expressa • Privacidade LGPD
                  </p>
                  <h3 className="text-lg font-bold text-[#3E2723]">
                    Confirmar Chegada na Portaria
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLgpdModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-4 text-xs leading-relaxed text-[#3E2723]">
              Sua privacidade vem primeiro: a PetFlow <strong>não</strong>{" "}
              rastreia seu trajeto nem armazena sua localização em segundo plano.
              Usamos o GPS apenas neste momento para confirmar sua chegada na
              portaria e agilizar a entrega do seu cão.
            </div>

            {gpsWarning ? (
              <div className="mt-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <p className="font-semibold">
                  Você parece estar a cerca de {gpsWarning.distanceLabel} da
                  unidade, mas pode confirmar mesmo assim caso o GPS do aparelho
                  esteja impreciso.
                </p>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => submitGateArrival(true, gpsWarning.coords)}
                  className="w-full cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Confirmar Chegada Mesmo Assim
                </button>
              </div>
            ) : null}

            {gpsError ? (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-950">
                {gpsError}
              </div>
            ) : null}

            <div className="mt-5 space-y-2.5">
              {!gpsWarning ? (
                <button
                  type="button"
                  disabled={isPending || gpsLoading}
                  onClick={handleConfirmWithGps}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <MapPin className="h-4 w-4" />
                  {gpsLoading
                    ? "Confirmando localização..."
                    : "Confirmar Chegada com GPS"}
                </button>
              ) : null}

              <button
                type="button"
                disabled={isPending || gpsLoading}
                onClick={() => submitGateArrival(false, null)}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-4 py-2.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0] disabled:opacity-50"
              >
                <MapPinCheck className="h-4 w-4 text-[#7C4A21]" />
                Confirmar Manualmente sem GPS
              </button>
            </div>
          </div>
        </div>
      ) : null}
      </div>

      {/* ==================================================================== */}
      {/* MODAL OBRIGATÓRIO DE ACEITE LGPD & TERMOS (PRIMEIRO ACESSO)          */}
      {/* ==================================================================== */}
      {!lgpdAccepted ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lgpd-consent-title"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm print:hidden"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-2xl sm:p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#7C4A21] text-white">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#7C4A21]">
                  Conformidade LGPD • Lei nº 13.709/2018
                </p>
                <h2
                  id="lgpd-consent-title"
                  className="text-lg font-bold text-[#3E2723]"
                >
                  Política de Privacidade & Termos de Uso
                </h2>
              </div>
            </div>

            <div className="mt-5 space-y-3 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4 text-xs leading-relaxed text-[#3E2723]">
              <p>
                Para acessar o Portal do Tutor da{" "}
                <strong>{tenantName}</strong> na plataforma{" "}
                <strong>PetFlow</strong>, confirme seu acordo com nossas
                práticas de proteção de dados:
              </p>
              <ul className="list-disc space-y-1.5 pl-4 text-[#5D4037]">
                <li>
                  <strong>Isolamento por Unidade:</strong> seus dados e os dos
                  seus cães são isolados exclusivamente para esta creche.
                </li>
                <li>
                  <strong>Portaria GPS sem Rastreamento:</strong> a localização
                  só é consultada pontualmente se você clicar em{" "}
                  <em>&quot;Cheguei na Portaria&quot;</em>, com opção manual sem
                  GPS.
                </li>
                <li>
                  <strong>Segurança Jurídica:</strong> assinaturas de contratos
                  registram data, hora e IP da sessão para autenticidade.
                </li>
              </ul>
              <div className="flex flex-wrap gap-4 pt-1 font-semibold text-[#7C4A21]">
                <a
                  href="/privacidade"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-[#653B19]"
                >
                  Ler Política de Privacidade (LGPD)
                </a>
                <a
                  href="/termos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-[#653B19]"
                >
                  Ler Termos de Uso
                </a>
              </div>
            </div>

            {lgpdAcceptError ? (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                {lgpdAcceptError}
              </div>
            ) : null}

            <button
              type="button"
              disabled={acceptingLgpd}
              onClick={handleAcceptLgpd}
              className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-3.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#653B19] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {acceptingLgpd
                ? "Registrando aceite..."
                : "Li e aceito os Termos de Uso e Política de Privacidade (LGPD)"}
            </button>
          </div>
        </div>
      ) : null}

      {/* ==================================================================== */}
      {/* MODAL DE LEITURA, ASSINATURA DIGITAL COM IP & IMPRESSÃO PDF          */}
      {/* ==================================================================== */}
      {activeContractModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs print:static print:bg-white print:p-0">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E6D9C8] bg-white shadow-2xl print:max-h-none print:border-none print:shadow-none">
            <div className="flex items-center justify-between border-b border-[#E6D9C8] bg-[#FAF6F0] px-5 py-3.5 print:hidden">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#7C4A21]">
                  {tenantName} • {activeContractModal.branchName}
                </p>
                <h3 className="text-sm font-bold text-[#3E2723]">
                  {activeContractModal.title}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {activeContractModal.status === "SIGNED" ? (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir / Salvar PDF
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setActiveContractModal(null)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white p-2 text-[#3E2723] hover:bg-[#FAF6F0]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 print:overflow-visible print:p-4">
              <div
                dangerouslySetInnerHTML={{
                  __html: sanitizeContractHtml(activeContractModal.contentHtml),
                }}
              />

              {activeContractModal.status === "SIGNED" &&
              activeContractModal.signedAt ? (
                <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50 p-4 text-xs text-emerald-950">
                  <p className="flex items-center gap-1.5 font-bold">
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                    SELO DE ASSINATURA ELETRÔNICA PETFLOW
                  </p>
                  <p className="mt-1">
                    Assinado digitalmente por{" "}
                    <strong>{activeContractModal.tutorName}</strong> em{" "}
                    <strong>
                      {formatDateBR(activeContractModal.signedAt)} às{" "}
                      {formatTimeSP(activeContractModal.signedAt)}
                    </strong>{" "}
                    • IP registrado:{" "}
                    <strong>
                      {activeContractModal.signedIp || "Não identificado"}
                    </strong>
                  </p>
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border-2 border-[#7C4A21]/40 bg-[#FAF6F0] p-4 print:hidden">
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold text-[#3E2723]">
                    <input
                      type="checkbox"
                      checked={contractAccepted}
                      onChange={(e) => setContractAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#7C4A21]"
                    />
                    <span>
                      Li e concordo com os termos deste contrato/aditivo
                    </span>
                  </label>

                  {signError ? (
                    <p className="text-xs font-semibold text-red-700">
                      {signError}
                    </p>
                  ) : null}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!contractAccepted || signingContract}
                      onClick={handleSignContract}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#653B19] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <FileSignature className="h-4 w-4" />
                      {signingContract
                        ? "Registrando Assinatura..."
                        : "Assinar Digitalmente"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
