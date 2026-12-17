"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import {
  Bath,
  BedDouble,
  BookOpenText,
  Cake,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Dog as DogIcon,
  FileCheck2,
  FileSignature,
  MapPinCheck,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Syringe,
  Upload,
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
import { ChargeDetailsAccordion } from "@/components/finance/ChargeDetailsAccordion";
import { TutorCoTutorRequestModal } from "@/components/tutor/tutor-co-tutor-request-modal";
import {
  TutorMessagesSection,
  type TutorAnnouncementItem,
  type TutorDirectChatItem,
} from "@/components/tutor/tutor-messages-section";
import {
  TutorStaysSection,
  type TutorHotelStayItem,
} from "@/components/tutor/tutor-stays-section";
import type { ChargeBreakdownItem } from "@/lib/finance-breakdown";
import {
  BATH_SERVICE_OPTIONS,
  BATH_STATUS_LABELS,
  DOG_SIZE_LABELS,
  HOTEL_RESERVATION_STATUS_LABELS,
  MEAL_STATUS_LABELS,
  STOOL_STATUS_LABELS,
  WEEKDAY_OPTIONS,
} from "@/lib/constants";
import {
  formatDateBR,
  formatShortDateBR,
  formatTimeSP,
  toSaoPauloDateString,
} from "@/lib/date";
import {
  calculateHotelStayBilling,
  formatHotelStaySummaryLabel,
} from "@/lib/hotel-pricing";
import { sanitizeContractHtml } from "@/lib/html-security";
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
  branchHotelDailyRate?: number;
  branchHotelExtraHourRate?: number;
  branchHotelExtraHourToleranceMinutes?: number;
  todayStatus: "HOTEL" | "DAYCARE" | "CHECKED_OUT" | "HOME";
  checkedOutAt: string | null;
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
  expectedCheckInTime: string;
  expectedCheckOutTime: string;
  estimatedDays: number;
  estimatedExtraHours: number;
  dailyRate: number;
  extraHourRate: number;
  dailyCapApplied: boolean;
  status: HotelReservationStatus;
  notes: string | null;
}

export interface TutorCoTutorSummary {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  email: string;
  cpfMasked: string | null;
}

export interface TutorCoTutorRequestSummary {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  relationship: string;
  cpfMasked: string | null;
  status: string;
  adminNote: string | null;
  createdAt: string;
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
  itemsBreakdown: ChargeBreakdownItem[];
  paymentProofStatus: string;
  paymentProofUploadedAt: string | null;
  pixCode: string | null;
  pixRecipientName: string | null;
  pixCity: string | null;
}

export interface TutorReplacementCreditSummary {
  id: string;
  dogId: string;
  dogName: string;
  dogFixedWeekdays: number[];
  referenceMonth: string;
  expiresAt: string;
  sourceDate: string;
  reason: string | null;
}

export interface TutorReplacementRequestSummary {
  id: string;
  dogId: string;
  dogName: string;
  requestedDate: string;
  tutorNote: string | null;
  status: string;
  adminNote: string | null;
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
  coTutorRequests?: TutorCoTutorRequestSummary[];
  isPrimaryTutor?: boolean;
  approvedAdaptations: TutorApprovedAdaptationItem[];
  contracts: TutorContractSummary[];
  ledgerEntries: TutorLedgerSummary[];
  authorizedPickupsText: string | null;
  currentUserId: string;
  defaultTutorId: string | null;
  announcements: TutorAnnouncementItem[];
  directMessages: TutorDirectChatItem[];
  unreadMessagesCount?: number;
  replacementCredits?: TutorReplacementCreditSummary[];
  replacementRequests?: TutorReplacementRequestSummary[];
  ownDogBirthdays?: {
    dogId: string;
    dogName: string;
    turningAge: number;
    daysUntil: number;
    isToday: boolean;
  }[];
  branchBirthdaysMural?: {
    firstName: string;
    breed: string;
    dayMonth: string;
  }[];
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
    label: "Retirado hoje",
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
  coTutorRequests = [],
  isPrimaryTutor = false,
  approvedAdaptations,
  contracts,
  ledgerEntries,
  authorizedPickupsText,
  currentUserId,
  defaultTutorId,
  announcements,
  directMessages,
  unreadMessagesCount = 0,
  replacementCredits = [],
  replacementRequests = [],
  ownDogBirthdays = [],
  branchBirthdaysMural = [],
}: TutorPortalClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [coTutorRequestModalOpen, setCoTutorRequestModalOpen] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [liveDogs, setLiveDogs] = useState<TutorDogCardData[]>(dogs);
  const [livePickupNotices, setLivePickupNotices] = useState<
    TutorActivePickupNotice[]
  >(activePickupNotices);
  const [syncingStatus, setSyncingStatus] = useState(false);

  useEffect(() => {
    setLiveDogs(dogs);
  }, [dogs]);

  useEffect(() => {
    setLivePickupNotices(activePickupNotices);
  }, [activePickupNotices]);

  const presentDogs = useMemo(
    () =>
      liveDogs.filter(
        (d) => d.todayStatus === "HOTEL" || d.todayStatus === "DAYCARE"
      ),
    [liveDogs]
  );

  const [selectedPickupDogIds, setSelectedPickupDogIds] = useState<string[]>(
    () =>
      dogs
        .filter((d) => d.todayStatus === "HOTEL" || d.todayStatus === "DAYCARE")
        .map((d) => d.id)
  );

  useEffect(() => {
    const presentIds = new Set(presentDogs.map((d) => d.id));
    setSelectedPickupDogIds((prev) => {
      const filtered = prev.filter((id) => presentIds.has(id));
      if (filtered.length > 0) return filtered;
      return presentDogs.map((d) => d.id);
    });
  }, [presentDogs]);

  const syncInFlightRef = useRef(false);

  const syncLiveStatus = useCallback(
    async (manual = false) => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      if (manual) setSyncingStatus(true);
      try {
        const res = await fetch("/api/tutor/live-status", {
          method: "GET",
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          dogs?: {
            id: string;
            todayStatus: TutorDogCardData["todayStatus"];
            checkedOutAt: string | null;
            todayDiaryStatus: string | null;
          }[];
          activePickupNotices?: TutorActivePickupNotice[];
        };

        if (!data.dogs) return;

        const statusMap = new Map(data.dogs.map((d) => [d.id, d]));
        let changed = false;

        setLiveDogs((prev) => {
          const next = prev.map((dog) => {
            const remote = statusMap.get(dog.id);
            if (!remote) return dog;
            if (
              remote.todayStatus !== dog.todayStatus ||
              remote.checkedOutAt !== dog.checkedOutAt ||
              (remote.todayDiaryStatus ?? null) !==
                (dog.todayDiary?.status ?? null)
            ) {
              changed = true;
              return {
                ...dog,
                todayStatus: remote.todayStatus,
                checkedOutAt: remote.checkedOutAt,
                todayDiary: dog.todayDiary
                  ? {
                      ...dog.todayDiary,
                      status:
                        remote.todayDiaryStatus ?? dog.todayDiary.status,
                    }
                  : dog.todayDiary,
              };
            }
            return dog;
          });
          return changed ? next : prev;
        });

        if (data.activePickupNotices) {
          setLivePickupNotices((prev) => {
            const prevJson = JSON.stringify(prev);
            const nextJson = JSON.stringify(data.activePickupNotices);
            if (prevJson !== nextJson) {
              changed = true;
              return data.activePickupNotices!;
            }
            return prev;
          });
        }

        if (changed || manual) {
          router.refresh();
        }
      } catch {
        // Silencioso em caso de rede instável no PWA
      } finally {
        syncInFlightRef.current = false;
        if (manual) setSyncingStatus(false);
      }
    },
    [router]
  );

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncLiveStatus(false);
      }
    };
    const handleFocusOrShow = () => {
      void syncLiveStatus(false);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocusOrShow);
    window.addEventListener("pageshow", handleFocusOrShow);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocusOrShow);
      window.removeEventListener("pageshow", handleFocusOrShow);
    };
  }, [syncLiveStatus]);

  useEffect(() => {
    const hasActivePresenceOrNotice =
      presentDogs.length > 0 || livePickupNotices.length > 0;
    if (!hasActivePresenceOrNotice) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncLiveStatus(false);
      }
    }, 20_000);

    return () => window.clearInterval(timer);
  }, [presentDogs.length, livePickupNotices.length, syncLiveStatus]);
  const [estimatedTime, setEstimatedTime] = useState<string>(
    ESTIMATED_OPTIONS[0]
  );

  const [lgpdAccepted, setLgpdAccepted] = useState(!requiresLgpdAcceptance);
  const [acceptingLgpd, setAcceptingLgpd] = useState(false);
  const [lgpdAcceptError, setLgpdAcceptError] = useState<string | null>(null);

  // Formulário Pedir Banho
  const [bathDogId, setBathDogId] = useState(dogs[0]?.id ?? "");
  const [bathDate, setBathDate] = useState(todaySP);
  const [bathService, setBathService] = useState<string>(
    BATH_SERVICE_OPTIONS[0]
  );
  const [bathCoatDetails, setBathCoatDetails] = useState("");

  // Modal Solicitar Reposição
  const [replacementModalCredit, setReplacementModalCredit] =
    useState<TutorReplacementCreditSummary | null>(null);
  const [replacementDate, setReplacementDate] = useState("");
  const [replacementNote, setReplacementNote] = useState("");
  const [replacementSubmitting, setReplacementSubmitting] = useState(false);
  const [replacementError, setReplacementError] = useState<string | null>(null);

  // Formulário Reservar Hotel (Multi-cães)
  const [hotelDogIds, setHotelDogIds] = useState<string[]>(() =>
    dogs.map((d) => d.id)
  );
  const [hotelCheckIn, setHotelCheckIn] = useState(todaySP);
  const [hotelCheckOut, setHotelCheckOut] = useState(() => {
    const d = new Date(`${todaySP}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [hotelCheckInTime, setHotelCheckInTime] = useState("09:00");
  const [hotelCheckOutTime, setHotelCheckOutTime] = useState("09:00");
  const [hotelCheckOutTimeEdited, setHotelCheckOutTimeEdited] = useState(false);
  const [hotelNotes, setHotelNotes] = useState("");

  // Contratos & Assinatura Digital com IP
  const [activeContractModal, setActiveContractModal] =
    useState<TutorContractSummary | null>(null);
  const [contractAccepted, setContractAccepted] = useState(false);
  const [signingContract, setSigningContract] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);

  // Pix Copia e Cola & Comprovante de Pagamento
  const [localLedgerOverrides, setLocalLedgerOverrides] = useState<
    Record<string, { paymentProofStatus: string; paymentProofUploadedAt: string }>
  >({});
  const [pixModalEntry, setPixModalEntry] =
    useState<TutorLedgerSummary | null>(null);
  const [pixQrDataUrl, setPixQrDataUrl] = useState<string | null>(null);
  const [pixCopied, setPixCopied] = useState(false);
  const [uploadingProofId, setUploadingProofId] = useState<string | null>(null);
  const proofInputRef = useRef<HTMLInputElement | null>(null);
  const proofTargetEntryIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pixModalEntry?.pixCode) {
      setPixQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(pixModalEntry.pixCode, {
      width: 240,
      margin: 2,
      color: { dark: "#3E2723", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setPixQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPixQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [pixModalEntry]);

  async function handleCopyPixCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setPixCopied(true);
      window.setTimeout(() => setPixCopied(false), 2500);
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível copiar automaticamente. Selecione e copie o código Pix.",
      });
    }
  }

  function triggerProofUpload(entryId: string) {
    proofTargetEntryIdRef.current = entryId;
    if (proofInputRef.current) {
      proofInputRef.current.value = "";
      proofInputRef.current.click();
    }
  }

  async function handleProofFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const entryId = proofTargetEntryIdRef.current;
    if (!file || !entryId) return;

    const allowedTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ]);
    if (!allowedTypes.has(file.type)) {
      setFeedback({
        type: "error",
        text: "Formato não suportado. Envie JPG, PNG, WEBP ou PDF.",
      });
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "O comprovante excede o limite máximo de 3MB.",
      });
      return;
    }

    setUploadingProofId(entryId);
    setFeedback(null);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Falha ao ler arquivo"));
        reader.readAsDataURL(file);
      });

      const res = await fetch(`/api/tutor/invoices/${entryId}/proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proofDataUrl: dataUrl }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        paymentProofStatus?: string;
        paymentProofUploadedAt?: string;
      };

      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Não foi possível enviar o comprovante.",
        });
        return;
      }

      setLocalLedgerOverrides((prev) => ({
        ...prev,
        [entryId]: {
          paymentProofStatus: data.paymentProofStatus ?? "PENDING_REVIEW",
          paymentProofUploadedAt:
            data.paymentProofUploadedAt ?? new Date().toISOString(),
        },
      }));
      setFeedback({
        type: "success",
        text:
          data.message ??
          "Comprovante enviado! Aguardando conferência da equipe.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao enviar o comprovante.",
      });
    } finally {
      setUploadingProofId(null);
    }
  }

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

  function handleConfirmGateArrival() {
    if (selectedPickupDogIds.length === 0) {
      setFeedback({
        type: "error",
        text: "Selecione pelo menos um cão presente para avisar a portaria.",
      });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await confirmGateArrivalAction({
        dogIds: selectedPickupDogIds,
        useGps: false,
        tutorLatitude: null,
        tutorLongitude: null,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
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

  function openReplacementModal(credit: TutorReplacementCreditSummary) {
    setReplacementModalCredit(credit);
    setReplacementDate("");
    setReplacementNote("");
    setReplacementError(null);
  }

  async function handleSubmitReplacementRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!replacementModalCredit) return;
    if (!replacementDate) {
      setReplacementError("Escolha a data desejada para a reposição.");
      return;
    }

    setReplacementSubmitting(true);
    setReplacementError(null);

    try {
      const res = await fetch("/api/tutor/replacement-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dogId: replacementModalCredit.dogId,
          creditId: replacementModalCredit.id,
          requestedDate: replacementDate,
          tutorNote: replacementNote.trim() || undefined,
        }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !body.ok) {
        setReplacementError(
          body.error ?? "Não foi possível enviar a solicitação."
        );
        return;
      }

      setReplacementModalCredit(null);
      setFeedback({
        type: "success",
        text:
          body.message ??
          "Solicitação de reposição enviada para aprovação da creche!",
      });
      router.refresh();
    } catch {
      setReplacementError("Erro de conexão ao enviar solicitação.");
    } finally {
      setReplacementSubmitting(false);
    }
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

  const selectedHotelDogs = useMemo(
    () => dogs.filter((d) => hotelDogIds.includes(d.id)),
    [dogs, hotelDogIds]
  );

  const tutorHotelBillingPreview = useMemo(() => {
    if (!hotelCheckIn || !hotelCheckOut || selectedHotelDogs.length === 0) {
      return null;
    }
    const primaryDog = selectedHotelDogs[0];
    const dailyRate = hasExemptBenefit
      ? 0
      : (primaryDog.branchHotelDailyRate ?? 140);
    const extraHourRate = hasExemptBenefit
      ? 0
      : (primaryDog.branchHotelExtraHourRate ?? 25);
    const toleranceMinutes =
      primaryDog.branchHotelExtraHourToleranceMinutes ?? 15;

    return calculateHotelStayBilling({
      checkInDate: hotelCheckIn,
      checkInTime: hotelCheckInTime,
      checkOutDate: hotelCheckOut,
      checkOutTime: hotelCheckOutTime,
      dailyRate,
      extraHourRate,
      toleranceMinutes,
    });
  }, [
    hotelCheckIn,
    hotelCheckInTime,
    hotelCheckOut,
    hotelCheckOutTime,
    selectedHotelDogs,
    hasExemptBenefit,
  ]);

  function handleRequestHotel(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (tutorHotelBillingPreview && !tutorHotelBillingPreview.ok) {
      setFeedback({ type: "error", text: tutorHotelBillingPreview.error });
      return;
    }
    startTransition(async () => {
      const res = await requestHotelFromTutorAction({
        dogIds: hotelDogIds,
        checkInDate: hotelCheckIn,
        checkOutDate: hotelCheckOut,
        expectedCheckInTime: hotelCheckInTime,
        expectedCheckOutTime: hotelCheckOutTime,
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
    () => liveDogs.filter((d) => d.todayDiary !== null),
    [liveDogs]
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
                  {pendingContracts.length === 1
                    ? pendingContracts[0].type === "HOTEL"
                      ? "Você tem um Contrato de Hospedagem aguardando sua assinatura digital"
                      : pendingContracts[0].type === "ADDENDUM"
                        ? "Você tem um Aditivo Contratual aguardando sua assinatura digital"
                        : "Você tem um Contrato aguardando sua assinatura digital"
                    : `Você tem ${pendingContracts.length} documentos aguardando sua assinatura digital`}
                </p>
                <p className="text-xs text-[#6D4C41]">
                  {pendingContracts[0].title} •{" "}
                  {pendingContracts[0].type === "HOTEL"
                    ? "Valor estimado"
                    : "Mensalidade"}
                  :{" "}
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

      {ownDogBirthdays.length > 0 ? (
        <div className="rounded-2xl border-2 border-[#7C4A21]/40 bg-[#FFF8EE] p-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
              <Cake className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              {ownDogBirthdays.map((b) => (
                <p
                  key={b.dogId}
                  className="text-sm font-semibold text-[#3E2723]"
                >
                  {b.isToday
                    ? `🎉 Parabéns, ${b.dogName}! Hoje comemoramos os ${b.turningAge} ${
                        b.turningAge === 1 ? "aninho" : "aninhos"
                      } com muito carinho na ${tenantName}! 🐾🎂`
                    : `🎂 Falta${b.daysUntil === 1 ? "" : "m"} ${
                        b.daysUntil
                      } ${b.daysUntil === 1 ? "dia" : "dias"} para o aniversário de ${
                        b.turningAge
                      } ${b.turningAge === 1 ? "ano" : "anos"} do(a) ${
                        b.dogName
                      }!`}
                </p>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {branchBirthdaysMural.length > 0 ? (
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-4 shadow-xs">
          <div className="mb-2.5 flex items-center gap-2">
            <Cake className="h-4 w-4 text-[#7C4A21]" />
            <h3 className="text-sm font-semibold text-[#3E2723]">
              Aniversariantes do Mês na Creche
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {branchBirthdaysMural.map((item, idx) => (
              <span
                key={`${item.firstName}-${item.dayMonth}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E6D9C8] bg-[#FAF6F0] px-3 py-1 text-xs text-[#3E2723]"
              >
                <strong className="text-[#7C4A21]">{item.dayMonth}</strong>
                <span>{item.firstName}</span>
                <span className="text-[#6D4C41]">({item.breed})</span>
              </span>
            ))}
          </div>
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold text-[#3E2723]">
            Status de Hoje & Meus Cães ({liveDogs.length})
          </h2>
          <button
            type="button"
            disabled={syncingStatus}
            onClick={() => void syncLiveStatus(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#FAF6F0] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncingStatus ? "animate-spin" : ""}`}
            />
            {syncingStatus ? "Atualizando..." : "Atualizar"}
          </button>
        </div>

        {/* Card de Créditos de Reposição Disponíveis & Solicitações do Mês */}
        {replacementCredits.length > 0 || replacementRequests.length > 0 ? (
          <div className="rounded-2xl border border-[#DFD2C0] bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21] border border-[#E6D9C8]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#3E2723]">
                    Créditos de Reposição
                  </h3>
                  <p className="text-xs text-[#6D4C41]">
                    Utilize seus créditos de faltas justificadas dentro do mesmo mês.
                  </p>
                </div>
              </div>
            </div>

            {replacementCredits.length > 0 ? (
              <div className="space-y-2.5">
                {(() => {
                  const grouped = new Map<
                    string,
                    {
                      dogId: string;
                      dogName: string;
                      count: number;
                      firstCredit: TutorReplacementCreditSummary;
                    }
                  >();
                  for (const credit of replacementCredits) {
                    const existing = grouped.get(credit.dogId);
                    if (existing) {
                      existing.count += 1;
                    } else {
                      grouped.set(credit.dogId, {
                        dogId: credit.dogId,
                        dogName: credit.dogName,
                        count: 1,
                        firstCredit: credit,
                      });
                    }
                  }
                  return Array.from(grouped.values()).map((entry) => (
                    <div
                      key={entry.dogId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/70 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#3E2723]">
                          {entry.dogName}:{" "}
                          <span className="text-[#7C4A21]">
                            {entry.count} crédito(s) de reposição disponível(is)
                          </span>
                        </p>
                        <p className="text-xs text-[#6D4C41]">
                          Válido até{" "}
                          <strong>
                            {formatDateBR(entry.firstCredit.expiresAt)}
                          </strong>{" "}
                          (falta em {formatDateBR(entry.firstCredit.sourceDate)})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openReplacementModal(entry.firstCredit)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                        Solicitar Reposição
                      </button>
                    </div>
                  ));
                })()}
              </div>
            ) : null}

            {replacementRequests.length > 0 ? (
              <div className="space-y-2 border-t border-[#EFE6DA] pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6D4C41]">
                  Solicitações deste mês
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {replacementRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/50 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#3E2723]">
                          {req.dogName} • {formatDateBR(req.requestedDate)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            req.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800"
                              : req.status === "REJECTED"
                                ? "bg-red-100 text-red-800"
                                : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {req.status === "APPROVED"
                            ? "Aprovada"
                            : req.status === "REJECTED"
                              ? "Recusada"
                              : "Aguardando aprovação"}
                        </span>
                      </div>
                      {req.status === "APPROVED" ? (
                        <p className="mt-1 text-[11px] text-emerald-800">
                          Aprovada para {formatDateBR(req.requestedDate)}
                        </p>
                      ) : req.status === "REJECTED" ? (
                        <p className="mt-1 text-[11px] text-red-800">
                          Recusada{req.adminNote ? ` — ${req.adminNote}` : ""} — crédito liberado para nova escolha
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-[#6D4C41]">
                          Aguardando aprovação para {formatDateBR(req.requestedDate)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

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
            {livePickupNotices.length > 0 ? (
              <div className="mt-4 space-y-2">
                {livePickupNotices.map((notice) => {
                  const names = notice.dogNames.join(" + ");
                  if (notice.arrivedAtGate) {
                    return (
                      <div
                        key={notice.id}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950"
                      >
                        <MapPinCheck className="h-5 w-5 shrink-0 text-emerald-700" />
                        <span>
                          Chegada confirmada na portaria às{" "}
                          <strong>{formatTimeSP(notice.arrivedAtGateAt)}</strong>.
                          Nossa equipe já está preparando{" "}
                          <strong>{names}</strong>.
                        </span>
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
                onClick={handleConfirmGateArrival}
                className={
                  livePickupNotices.some((n) => !n.arrivedAtGate)
                    ? "inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50 sm:text-sm"
                    : "inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-600/40 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 sm:text-sm"
                }
              >
                <MapPinCheck className="h-4 w-4" />
                {livePickupNotices.some((n) => !n.arrivedAtGate)
                  ? "Cheguei na Portaria"
                  : "Já estou na portaria"}
              </button>
            </div>
          </div>
        ) : null}

        {liveDogs.length === 0 ? (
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
            {liveDogs.map((dog) => {
              const statusMeta = DOG_TODAY_STATUS_META[dog.todayStatus];
              const statusLabel =
                dog.todayStatus === "CHECKED_OUT" && dog.checkedOutAt
                  ? `Retirado hoje às ${formatTimeSP(dog.checkedOutAt)}`
                  : statusMeta.label;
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
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.className}`}
                          >
                            {statusLabel}
                          </span>
                          <button
                            type="button"
                            disabled={syncingStatus}
                            onClick={() => void syncLiveStatus(true)}
                            title="Atualizar status"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DFD2C0] bg-[#FAF6F0] px-2 py-0.5 text-[11px] font-semibold text-[#7C4A21] hover:bg-[#EFE6DA] disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${syncingStatus ? "animate-spin" : ""}`}
                            />
                            <span className="sr-only">Atualizar</span>
                          </button>
                        </div>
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
                <div className="space-y-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/60 p-2.5">
                  <p className="text-[11px] font-bold uppercase text-[#7C4A21]">
                    Entrada Prevista
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#6D4C41]">
                        Data *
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
                        className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-2 text-sm text-[#3E2723]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#6D4C41]">
                        Horário *
                      </label>
                      <input
                        type="time"
                        required
                        value={hotelCheckInTime}
                        onChange={(e) => {
                          const val = e.target.value;
                          setHotelCheckInTime(val);
                          if (!hotelCheckOutTimeEdited) {
                            setHotelCheckOutTime(val);
                          }
                        }}
                        className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-2 text-sm text-[#3E2723]"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/60 p-2.5">
                  <p className="text-[11px] font-bold uppercase text-[#7C4A21]">
                    Saída Prevista
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#6D4C41]">
                        Data *
                      </label>
                      <input
                        type="date"
                        required
                        min={hotelCheckIn || todaySP}
                        value={hotelCheckOut}
                        onChange={(e) => setHotelCheckOut(e.target.value)}
                        className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-2 text-sm text-[#3E2723]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#6D4C41]">
                        Horário *
                      </label>
                      <input
                        type="time"
                        required
                        value={hotelCheckOutTime}
                        onChange={(e) => {
                          setHotelCheckOutTimeEdited(true);
                          setHotelCheckOutTime(e.target.value);
                        }}
                        className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-2 text-sm text-[#3E2723]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {tutorHotelBillingPreview && tutorHotelBillingPreview.ok ? (
                <div className="space-y-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] p-3 text-xs text-[#3E2723]">
                  <p className="font-bold text-[#7C4A21]">
                    {formatShortDateBR(hotelCheckIn)} às {hotelCheckInTime} →{" "}
                    {formatShortDateBR(hotelCheckOut)} às {hotelCheckOutTime} (
                    {tutorHotelBillingPreview.formattedDuration})
                  </p>
                  <p className="font-semibold">
                    {tutorHotelBillingPreview.days} diária
                    {tutorHotelBillingPreview.days === 1 ? "" : "s"} (
                    {formatCurrencyBRL(tutorHotelBillingPreview.daysTotal)})
                    {tutorHotelBillingPreview.extraHours > 0
                      ? ` + ${tutorHotelBillingPreview.extraHours}h adiciona${
                          tutorHotelBillingPreview.extraHours === 1 ? "l" : "is"
                        } (${formatCurrencyBRL(
                          tutorHotelBillingPreview.extraHoursTotal
                        )})`
                      : ""}{" "}
                    ={" "}
                    <strong className="text-[#7C4A21]">
                      {formatCurrencyBRL(tutorHotelBillingPreview.grandTotal)}
                    </strong>
                    {selectedHotelDogs.length > 1
                      ? ` por cão • Total (${selectedHotelDogs.length} cães): ${formatCurrencyBRL(
                          tutorHotelBillingPreview.grandTotal *
                            selectedHotelDogs.length
                        )}`
                      : ""}
                  </p>
                  {tutorHotelBillingPreview.dailyCapApplied ? (
                    <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                      Teto de diária aplicado (mais econômico que cobrar horas
                      avulsas).
                    </p>
                  ) : null}
                </div>
              ) : tutorHotelBillingPreview && !tutorHotelBillingPreview.ok ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                  {tutorHotelBillingPreview.error}
                </div>
              ) : null}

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
                {recentHotelReservations.map((r) => {
                  const summaryLabel = formatHotelStaySummaryLabel(
                    r.estimatedDays,
                    r.estimatedExtraHours,
                    r.dailyCapApplied
                  );
                  const estimatedTotal = hasExemptBenefit
                    ? 0
                    : r.estimatedDays * r.dailyRate +
                      r.estimatedExtraHours * r.extraHourRate;

                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3.5 py-2.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-[#3E2723]">
                          Hotel • {r.dogName}
                        </p>
                        <p className="text-[#6D4C41]">
                          Check-in: {formatDateBR(r.checkInDate)} às{" "}
                          {r.expectedCheckInTime} → Check-out:{" "}
                          {formatDateBR(r.checkOutDate)} às{" "}
                          {r.expectedCheckOutTime}
                        </p>
                        <p className="font-semibold text-[#7C4A21]">
                          {summaryLabel} • Estimado:{" "}
                          {formatCurrencyBRL(estimatedTotal)} (
                          {formatCurrencyBRL(r.dailyRate)}/dia •{" "}
                          {formatCurrencyBRL(r.extraHourRate)}/h extra)
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#7C4A21] border border-[#E6D9C8]">
                        {HOTEL_RESERVATION_STATUS_LABELS[r.status] ?? r.status}
                      </span>
                    </div>
                  );
                })}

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
              <div className="space-y-3">
                {ledgerEntries.map((entry) => {
                  const statusMeta = LEDGER_STATUS_META[entry.status];
                  const override = localLedgerOverrides[entry.id];
                  const proofStatus =
                    override?.paymentProofStatus ?? entry.paymentProofStatus;
                  const isUploadingProof = uploadingProofId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      className="space-y-2.5 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/60 px-3.5 py-3 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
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

                      {proofStatus === "PENDING_REVIEW" && entry.status === "OPEN" ? (
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-semibold text-sky-900">
                          <Clock className="h-3.5 w-3.5" />
                          Comprovante enviado • Aguardando conferência
                        </div>
                      ) : proofStatus === "REJECTED" && entry.status === "OPEN" ? (
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-semibold text-red-800">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Comprovante recusado • Envie um novo arquivo
                        </div>
                      ) : null}

                      <ChargeDetailsAccordion
                        items={entry.itemsBreakdown}
                        totalAmount={entry.amount}
                        compact
                      />

                      {entry.status === "OPEN" && entry.amount > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {entry.pixCode ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPixCopied(false);
                                setPixModalEntry(entry);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#653B19]"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              Pagar via Pix
                            </button>
                          ) : null}

                          <button
                            type="button"
                            disabled={isUploadingProof}
                            onClick={() => triggerProofUpload(entry.id)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0] disabled:opacity-50"
                          >
                            <Upload className="h-3.5 w-3.5 text-[#7C4A21]" />
                            {isUploadingProof
                              ? "Enviando..."
                              : proofStatus === "PENDING_REVIEW"
                                ? "Reenviar Comprovante"
                                : "Anexar Comprovante"}
                          </button>
                        </div>
                      ) : null}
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              c.type === "HOTEL"
                                ? "bg-amber-50 text-amber-900 border border-amber-200"
                                : c.type === "ADDENDUM"
                                  ? "bg-sky-50 text-sky-900 border border-sky-200"
                                  : "bg-[#EFE6DA] text-[#5D3718]"
                            }`}
                          >
                            {c.type === "HOTEL"
                              ? "Contrato de Hotel"
                              : c.type === "ADDENDUM"
                                ? "Aditivo Creche"
                                : "Contrato Inicial"}
                          </span>
                          <p className="font-bold text-[#3E2723]">{c.title}</p>
                        </div>
                        <p className="text-[11px] text-[#6D4C41]">
                          {c.branchName} •{" "}
                          {c.type === "HOTEL"
                            ? "Valor estimado"
                            : "Valor mensal"}
                          :{" "}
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
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#7C4A21]" />
                <h3 className="text-base font-bold text-[#3E2723]">
                  Co-tutores &amp; Pessoas Autorizadas para Retirada
                </h3>
              </div>
              {isPrimaryTutor && dogs.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setCoTutorRequestModalOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
                >
                  + Solicitar Novo Co-tutor
                </button>
              ) : null}
            </div>

            {coTutors.length === 0 &&
            coTutorRequests.length === 0 &&
            !authorizedPickupsText ? (
              <p className="text-xs text-[#8D6E63]">
                Nenhum co-tutor ou pessoa autorizada adicional cadastrada.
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
                        {c.cpfMasked ? (
                          <p className="mt-1 font-mono text-[11px] text-[#6D4C41]">
                            CPF: {c.cpfMasked}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                {coTutorRequests.filter((r) => r.status !== "APPROVED").length > 0 ? (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6D4C41]">
                      Solicitações enviadas
                    </p>
                    {coTutorRequests
                      .filter((r) => r.status !== "APPROVED")
                      .map((r) => (
                        <div
                          key={r.id}
                          className="rounded-xl border border-[#E6D9C8] bg-white px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#3E2723]">
                              {r.fullName} ({r.relationship})
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                r.status === "PENDING"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-red-100 text-red-800"
                              }`}
                            >
                              {r.status === "PENDING"
                                ? "Aguardando aprovação da creche"
                                : "Não aprovada"}
                            </span>
                          </div>
                          {r.cpfMasked ? (
                            <p className="mt-0.5 font-mono text-[11px] text-[#6D4C41]">
                              CPF: {r.cpfMasked}
                            </p>
                          ) : null}
                          {r.status === "REJECTED" && r.adminNote ? (
                            <p className="mt-1 text-red-700">
                              Motivo: {r.adminNote}
                            </p>
                          ) : null}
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
                  <strong>Portaria Expressa sem Rastreamento:</strong> o aviso de
                  chegada na portaria é confirmado em 1 toque diretamente por
                  você, sem rastreamento contínuo de localização.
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
      <input
        ref={proofInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={handleProofFileChange}
        className="hidden"
      />

      {pixModalEntry && pixModalEntry.pixCode ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs print:hidden"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#7C4A21]">
                  Pagamento Instantâneo • Pix
                </p>
                <h3 className="text-base font-bold text-[#3E2723]">
                  {pixModalEntry.description}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPixModalEntry(null)}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white p-1.5 text-[#3E2723] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-[#E8DDD0] bg-[#FAF6F0] p-4 text-center">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Valor exato da cobrança
              </p>
              <p className="mt-1 text-2xl font-bold text-[#7C4A21]">
                {formatCurrencyBRL(pixModalEntry.amount)}
              </p>
              {pixModalEntry.pixRecipientName ? (
                <p className="mt-1 text-[11px] text-[#6D4C41]">
                  Recebedor: <strong>{pixModalEntry.pixRecipientName}</strong>
                  {pixModalEntry.pixCity ? ` • ${pixModalEntry.pixCity}` : ""}
                </p>
              ) : null}

              <div className="mt-4 flex justify-center">
                {pixQrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pixQrDataUrl}
                    alt="QR Code Pix"
                    className="h-48 w-48 rounded-xl border border-[#E6D9C8] bg-white p-2"
                  />
                ) : (
                  <div className="flex h-48 w-48 items-center justify-center rounded-xl border border-[#E6D9C8] bg-white text-xs text-[#6D4C41]">
                    Gerando QR Code...
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-semibold uppercase text-[#6D4C41]">
                Pix Copia e Cola
              </p>
              <div className="max-h-20 overflow-y-auto rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] p-2.5 font-mono text-[11px] break-all text-[#3E2723]">
                {pixModalEntry.pixCode}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyPixCode(pixModalEntry.pixCode!)}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#653B19]"
                >
                  {pixCopied ? (
                    <>
                      <Check className="h-4 w-4" />
                      Código Pix copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copiar código Pix
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = pixModalEntry.id;
                    setPixModalEntry(null);
                    triggerProofUpload(id);
                  }}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-4 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                >
                  <Upload className="h-4 w-4 text-[#7C4A21]" />
                  Anexar Comprovante
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modal Solicitar Reposição */}
      {replacementModalCredit ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#E6D9C8] bg-[#FAF6F0] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#3E2723]">
                  Solicitar Reposição
                </h3>
                <p className="mt-0.5 text-xs text-[#6D4C41]">
                  Crédito de{" "}
                  <strong className="text-[#3E2723]">
                    {replacementModalCredit.dogName}
                  </strong>{" "}
                  • válido até{" "}
                  {formatDateBR(replacementModalCredit.expiresAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplacementModalCredit(null)}
                className="cursor-pointer rounded-xl p-1.5 text-[#6D4C41] hover:bg-[#EFE6DA]"
                aria-label="Fechar modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitReplacementRequest}
              className="mt-4 space-y-4"
            >
              {(() => {
                const sameDogCredits = replacementCredits.filter(
                  (c) => c.dogId === replacementModalCredit.dogId
                );
                const maxDate = toSaoPauloDateString(
                  replacementModalCredit.expiresAt
                );
                const fixedLabels = replacementModalCredit.dogFixedWeekdays
                  .map(
                    (wd) =>
                      WEEKDAY_OPTIONS.find((w) => w.value === wd)?.short ?? ""
                  )
                  .filter(Boolean)
                  .join(", ");

                return (
                  <>
                    {replacementCredits.length > 1 ? (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                          Cão
                        </label>
                        <select
                          value={replacementModalCredit.id}
                          onChange={(e) => {
                            const found = replacementCredits.find(
                              (c) => c.id === e.target.value
                            );
                            if (found) setReplacementModalCredit(found);
                          }}
                          className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                        >
                          {replacementCredits.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.dogName} (falta {formatDateBR(c.sourceDate)})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                        Data desejada para reposição *
                      </label>
                      <input
                        type="date"
                        required
                        min={todaySP}
                        max={maxDate}
                        value={replacementDate}
                        onChange={(e) => setReplacementDate(e.target.value)}
                        className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                      />
                      <p className="mt-1.5 text-[11px] text-[#6D4C41]">
                        {fixedLabels
                          ? `Dias fixos de ${replacementModalCredit.dogName}: ${fixedLabels} — escolha outro dia útil deste mês.`
                          : `Escolha um dia útil deste mês até ${formatDateBR(maxDate)}.`}
                        {sameDogCredits.length > 1
                          ? ` (${sameDogCredits.length} créditos disponíveis)`
                          : ""}
                      </p>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                        Observação para a equipe{" "}
                        <span className="font-normal text-[#6D4C41]">
                          (opcional)
                        </span>
                      </label>
                      <textarea
                        rows={2}
                        value={replacementNote}
                        onChange={(e) => setReplacementNote(e.target.value)}
                        placeholder="Ex.: Horário previsto de chegada ou recado..."
                        className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                      />
                    </div>
                  </>
                );
              })()}

              {replacementError ? (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                  {replacementError}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={replacementSubmitting}
                  onClick={() => setReplacementModalCredit(null)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={replacementSubmitting}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {replacementSubmitting
                    ? "Enviando..."
                    : "Enviar Solicitação de Reposição"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {coTutorRequestModalOpen ? (
        <TutorCoTutorRequestModal
          dogs={dogs.map((d) => ({ id: d.id, name: d.name, breed: d.breed }))}
          onClose={() => setCoTutorRequestModalOpen(false)}
          onSuccess={(msg) => {
            setCoTutorRequestModalOpen(false);
            setFeedback({ type: "success", text: msg });
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
