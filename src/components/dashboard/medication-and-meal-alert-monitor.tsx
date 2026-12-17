"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertOctagon,
  ArrowRight,
  Bath,
  BedDouble,
  BellRing,
  CalendarDays,
  Car,
  ChevronDown,
  MapPinCheck,
  MessageSquare,
  Pill,
  UserPlus,
  Utensils,
  Volume2,
  X,
} from "lucide-react";
import type { MealSlotKey } from "@/lib/constants";
import { formatShortDateBR, formatTimeSP } from "@/lib/date";

interface DueMedicationAlert {
  id: string;
  attendanceId: string;
  dogId: string;
  dogName: string;
  medicationName: string;
  dosage: string;
  formLabel: string;
  scheduledTime: string;
  scheduledDateTime: string;
  overdueMinutes: number;
  isAdminEscalated: boolean;
}

interface DueMealAlert {
  key: string;
  meal: MealSlotKey;
  mealLabel: string;
  scheduledTime: string;
  overdueMinutes: number;
  isAdminEscalated: boolean;
  pendingDogs: {
    attendanceId: string;
    dogId: string;
    dogName: string;
  }[];
}

interface UnreadTutorMessageSummary {
  id: string;
  tutorId: string;
  tutorName: string;
  preview: string;
  createdAt: string;
}

interface ActivePickupNoticeAlert {
  id: string;
  dogNames: string[];
  tutorName: string;
  estimatedTime: string | null;
  arrivedAtGate: boolean;
  arrivedAtGateAt: string | null;
  arrivedSource: string | null;
}

interface LatestPendingBathRequest {
  id: string;
  dogName: string;
  tutorName: string;
  serviceName: string;
  scheduledDate: string;
}

interface LatestPendingHotelReservation {
  id: string;
  dogName: string;
  tutorName: string;
  checkInDate: string;
}

interface LatestPendingReplacementRequest {
  id: string;
  dogName: string;
  tutorName: string;
  requestedDate: string;
  createdAt: string;
}

interface LatestPendingCoTutorRequest {
  id: string;
  fullName: string;
  relationship: string;
  tutorName: string;
  createdAt: string;
}

interface OperationsAlertsPayload {
  branchId: string;
  branchName: string;
  todaySP: string;
  roles: {
    isMonitorOrStaff: boolean;
    isAdminOrManager: boolean;
    canManageOpsAdmin?: boolean;
  };
  config: {
    medicationAdminAlertMinutes: number;
    mealAdminAlertMinutes: number;
  };
  dueMedications: DueMedicationAlert[];
  escalatedMedications: DueMedicationAlert[];
  dueMeals: DueMealAlert[];
  escalatedMeals: DueMealAlert[];
  activePickupNotices?: ActivePickupNoticeAlert[];
  unreadTutorMessagesCount?: number;
  latestUnreadTutorMessage?: UnreadTutorMessageSummary | null;
  pendingHotelCount?: number;
  pendingBathCount?: number;
  pendingReplacementCount?: number;
  pendingOrdersCount?: number;
  pendingInsightsCount?: number;
  latestPendingBathRequest?: LatestPendingBathRequest | null;
  latestPendingHotelReservation?: LatestPendingHotelReservation | null;
  latestPendingReplacementRequest?: LatestPendingReplacementRequest | null;
  latestPendingCoTutorRequest?: LatestPendingCoTutorRequest | null;
}

const POLL_INTERVAL_MS = 45_000;
const MIN_REFETCH_GAP_MS = 15_000;
let lastAlertFetchAt = 0;
let lastAlertBranchId: string | null = null;
const SILENCED_STORAGE_KEY = "petflow_silenced_operational_alerts_v1";
const PICKUP_ARRIVED_SEEN_KEY = "petflow_pickup_arrived_seen_v1";
const ORDER_REQUESTS_SEEN_KEY = "petflow_order_requests_seen_v1";

function loadSessionKeySet(storageKey: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function persistSessionKeySet(storageKey: string, set: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(Array.from(set)));
  } catch {
    // Ignora quota errors
  }
}

function loadSilencedSet(): Set<string> {
  return loadSessionKeySet(SILENCED_STORAGE_KEY);
}

function persistSilencedSet(set: Set<string>) {
  persistSessionKeySet(SILENCED_STORAGE_KEY, set);
}

function playSoftNotificationTone() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.07, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + startOffset + duration
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    playNote(587.33, 0, 0.18);
    playNote(880, 0.16, 0.24);
    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Navegador pode bloquear áudio antes de interação do usuário
  }
}

interface MedicationAndMealAlertMonitorProps {
  branchId: string;
}

export function MedicationAndMealAlertMonitor({
  branchId,
}: MedicationAndMealAlertMonitorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<OperationsAlertsPayload | null>(null);
  const [silenced, setSilenced] = useState<Set<string>>(() =>
    loadSilencedSet()
  );
  const [countdown, setCountdown] = useState<number>(5);
  const [isPickupPopoverOpen, setIsPickupPopoverOpen] = useState(false);
  const [arrivedToast, setArrivedToast] =
    useState<ActivePickupNoticeAlert | null>(null);
  const [bathRequestToast, setBathRequestToast] =
    useState<LatestPendingBathRequest | null>(null);
  const [hotelRequestToast, setHotelRequestToast] =
    useState<LatestPendingHotelReservation | null>(null);
  const [replacementRequestToast, setReplacementRequestToast] =
    useState<LatestPendingReplacementRequest | null>(null);
  const [coTutorRequestToast, setCoTutorRequestToast] =
    useState<LatestPendingCoTutorRequest | null>(null);
  const lastSoundKeyRef = useRef<string | null>(null);
  const lastMessageSoundIdRef = useRef<string | null>(null);

  const silenceKeys = useCallback((keys: string[]) => {
    setSilenced((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        next.add(k);
      }
      persistSilencedSet(next);
      return next;
    });
  }, []);

  const fetchAlerts = useCallback(async (force = false) => {
    if (
      typeof document !== "undefined" &&
      document.visibilityState !== "visible"
    ) {
      return;
    }

    const now = Date.now();
    if (
      !force &&
      lastAlertBranchId === branchId &&
      now - lastAlertFetchAt < MIN_REFETCH_GAP_MS
    ) {
      return;
    }

    try {
      lastAlertFetchAt = now;
      lastAlertBranchId = branchId;
      const res = await fetch("/api/alerts/operations", { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as OperationsAlertsPayload;
      setData(body);
      if (typeof body.unreadTutorMessagesCount === "number") {
        window.dispatchEvent(
          new CustomEvent("petflow:unread-messages", {
            detail: { count: body.unreadTutorMessagesCount },
          })
        );
      }
      if (typeof body.pendingOrdersCount === "number") {
        window.dispatchEvent(
          new CustomEvent("petflow:pending-orders", {
            detail: { count: body.pendingOrdersCount },
          })
        );
      }
      if (typeof body.pendingInsightsCount === "number") {
        window.dispatchEvent(
          new CustomEvent("petflow:pending-insights", {
            detail: { count: body.pendingInsightsCount },
          })
        );
      }
    } catch {
      // Silencia erros transitórios de rede durante polling
    }
  }, [branchId]);

  useEffect(() => {
    void fetchAlerts();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchAlerts(true);
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchAlerts();
      }
    };

    const handleManualRefresh = () => {
      void fetchAlerts(true);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("petflow-alerts-refresh", handleManualRefresh);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("petflow-alerts-refresh", handleManualRefresh);
    };
  }, [branchId, fetchAlerts]);

  // Calcula o alerta ativo com prioridade:
  // 1) Escalonamento crítico para Admin (Medicação / Refeição atrasada)
  // 2) Alerta de Monitor (Hora da Medicação / Hora da Refeição)
  const activeAlert = useMemo(() => {
    if (!data) return null;

    if (data.roles.isAdminOrManager) {
      const escalatedMeds = data.escalatedMedications.filter(
        (m) => !silenced.has(`adm-med:${m.id}`)
      );
      if (
        escalatedMeds.length > 0 &&
        !pathname.startsWith("/dashboard/medicacao")
      ) {
        return {
          kind: "admin-medication" as const,
          soundKey: `adm-med:${escalatedMeds.map((m) => m.id).join(",")}`,
          primary: escalatedMeds[0],
          items: escalatedMeds,
        };
      }

      const escalatedMeals = data.escalatedMeals.filter(
        (m) => !silenced.has(`adm-meal:${m.key}`)
      );
      if (
        escalatedMeals.length > 0 &&
        !pathname.startsWith("/dashboard/alimentacao")
      ) {
        return {
          kind: "admin-meal" as const,
          soundKey: `adm-meal:${escalatedMeals.map((m) => m.key).join(",")}`,
          primary: escalatedMeals[0],
          items: escalatedMeals,
        };
      }
    }

    if (data.roles.isMonitorOrStaff) {
      const dueMeds = data.dueMedications.filter(
        (m) => !silenced.has(`mon-med:${m.id}`)
      );
      if (dueMeds.length > 0 && !pathname.startsWith("/dashboard/medicacao")) {
        return {
          kind: "monitor-medication" as const,
          soundKey: `mon-med:${dueMeds[0].id}`,
          primary: dueMeds[0],
          items: dueMeds,
        };
      }

      const dueMeals = data.dueMeals.filter(
        (m) => !silenced.has(`mon-meal:${m.key}`)
      );
      if (
        dueMeals.length > 0 &&
        !pathname.startsWith("/dashboard/alimentacao")
      ) {
        return {
          kind: "monitor-meal" as const,
          soundKey: `mon-meal:${dueMeals[0].key}`,
          primary: dueMeals[0],
          items: dueMeals,
        };
      }
    }

    return null;
  }, [data, pathname, silenced]);

  const unreadMessageToast = useMemo(() => {
    if (!data || !data.roles.isAdminOrManager) return null;
    const count = data.unreadTutorMessagesCount ?? 0;
    const latest = data.latestUnreadTutorMessage ?? null;
    if (count <= 0 || !latest) return null;
    if (silenced.has(`msg:${latest.id}`)) return null;
    return { count, latest };
  }, [data, silenced]);

  // Toca som suave quando surge um novo alerta operacional
  useEffect(() => {
    if (!activeAlert) {
      lastSoundKeyRef.current = null;
      return;
    }

    if (lastSoundKeyRef.current !== activeAlert.soundKey) {
      lastSoundKeyRef.current = activeAlert.soundKey;
      playSoftNotificationTone();
    }
  }, [activeAlert]);

  // Toca som suave quando surge uma nova mensagem não lida de tutor
  useEffect(() => {
    if (!unreadMessageToast) {
      return;
    }
    const latestId = unreadMessageToast.latest.id;
    if (lastMessageSoundIdRef.current !== latestId) {
      lastMessageSoundIdRef.current = latestId;
      playSoftNotificationTone();
    }
  }, [unreadMessageToast]);

  // Contagem regressiva automática de 5s para alertas de Monitor
  useEffect(() => {
    if (
      !activeAlert ||
      (activeAlert.kind !== "monitor-medication" &&
        activeAlert.kind !== "monitor-meal")
    ) {
      return;
    }

    setCountdown(5);
    const intervalId = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalId);
          if (activeAlert.kind === "monitor-medication") {
            silenceKeys(activeAlert.items.map((m) => `mon-med:${m.id}`));
            router.push("/dashboard/medicacao");
          } else {
            silenceKeys([`mon-meal:${activeAlert.primary.key}`]);
            router.push(
              `/dashboard/alimentacao?refeicao=${activeAlert.primary.meal}`
            );
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [activeAlert, router, silenceKeys]);

  // Dispara toast discreto (8s) + som suave quando um aviso chega na portaria pela primeira vez na sessão
  useEffect(() => {
    if (pathname.startsWith("/dashboard/tv")) return;
    const notices = data?.activePickupNotices ?? [];
    if (notices.length === 0) return;

    const seenSet = loadSessionKeySet(PICKUP_ARRIVED_SEEN_KEY);
    const newlyArrived = notices.find(
      (n) => n.arrivedAtGate && !seenSet.has(`${n.id}:arrived`)
    );
    if (!newlyArrived) return;

    for (const n of notices) {
      if (n.arrivedAtGate) {
        seenSet.add(`${n.id}:arrived`);
      }
    }
    persistSessionKeySet(PICKUP_ARRIVED_SEEN_KEY, seenSet);
    setArrivedToast(newlyArrived);
    playSoftNotificationTone();
  }, [data?.activePickupNotices, pathname]);

  // Dispara toast elegante no canto superior direito para nova solicitação de banho ou hotel
  useEffect(() => {
    if (!data?.roles.canManageOpsAdmin || pathname.startsWith("/dashboard/tv")) {
      return;
    }

    const seenSet = loadSessionKeySet(ORDER_REQUESTS_SEEN_KEY);
    let updated = false;
    let shouldPlayTone = false;

    const latestBath = data.latestPendingBathRequest;
    if (latestBath && !seenSet.has(`bath_req:${latestBath.id}`)) {
      seenSet.add(`bath_req:${latestBath.id}`);
      updated = true;
      shouldPlayTone = true;
      setBathRequestToast(latestBath);
    }

    const latestHotel = data.latestPendingHotelReservation;
    if (latestHotel && !seenSet.has(`hotel_req:${latestHotel.id}`)) {
      seenSet.add(`hotel_req:${latestHotel.id}`);
      updated = true;
      shouldPlayTone = true;
      setHotelRequestToast(latestHotel);
    }

    const latestReplacement = data.latestPendingReplacementRequest;
    if (latestReplacement && !seenSet.has(`replacement_req:${latestReplacement.id}`)) {
      seenSet.add(`replacement_req:${latestReplacement.id}`);
      updated = true;
      shouldPlayTone = true;
      setReplacementRequestToast(latestReplacement);
    }

    const latestCoTutor = data.latestPendingCoTutorRequest;
    if (latestCoTutor && !seenSet.has(`cotutor_req:${latestCoTutor.id}`)) {
      seenSet.add(`cotutor_req:${latestCoTutor.id}`);
      updated = true;
      shouldPlayTone = true;
      setCoTutorRequestToast(latestCoTutor);
    }

    if (updated) {
      persistSessionKeySet(ORDER_REQUESTS_SEEN_KEY, seenSet);
    }
    if (shouldPlayTone) {
      playSoftNotificationTone();
    }
  }, [
    data?.roles.canManageOpsAdmin,
    data?.latestPendingBathRequest,
    data?.latestPendingHotelReservation,
    data?.latestPendingReplacementRequest,
    data?.latestPendingCoTutorRequest,
    pathname,
  ]);

  useEffect(() => {
    if (!arrivedToast) return;
    const timer = window.setTimeout(() => {
      setArrivedToast(null);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [arrivedToast]);

  const activePickupNotices = useMemo(
    () => (pathname.startsWith("/dashboard/tv") ? [] : (data?.activePickupNotices ?? [])),
    [data?.activePickupNotices, pathname]
  );

  const arrivedPickupNotices = useMemo(
    () => activePickupNotices.filter((n) => n.arrivedAtGate),
    [activePickupNotices]
  );

  const pickupPillElement =
    activePickupNotices.length > 0 && !pathname.startsWith("/dashboard/tv") ? (
      <div className="fixed bottom-4 left-4 z-40 lg:left-72 print:hidden">
        {isPickupPopoverOpen ? (
          <div className="mb-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-3.5 shadow-xl">
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-[#EFE6DA] pb-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
                Portaria & Retiradas ({activePickupNotices.length})
              </p>
              <button
                type="button"
                onClick={() => setIsPickupPopoverOpen(false)}
                aria-label="Fechar lista de retiradas"
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="max-h-60 space-y-2 overflow-y-auto">
              {activePickupNotices.map((notice) => {
                const targetHref = data?.roles.canManageOpsAdmin
                  ? "/dashboard/checkout"
                  : "/dashboard/presenca";
                return (
                  <div
                    key={notice.id}
                    className={`rounded-xl border p-2.5 text-xs ${
                      notice.arrivedAtGate
                        ? "border-emerald-200 bg-emerald-50/70"
                        : "border-amber-200 bg-[#FAF6F0]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#3E2723]">
                          {notice.dogNames.join(" + ")}
                        </p>
                        <p className="truncate text-[11px] text-[#6D4C41]">
                          Tutor: {notice.tutorName}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          notice.arrivedAtGate
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {notice.arrivedAtGate
                          ? `Na portaria${notice.arrivedAtGateAt ? ` • ${formatTimeSP(notice.arrivedAtGateAt)}` : ""}`
                          : `A caminho • ${notice.estimatedTime || "Em breve"}`}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[#6D4C41]">
                        {notice.arrivedAtGate
                          ? notice.arrivedSource === "STAFF_RECEPTION"
                            ? "Origem: Recepção"
                            : "Origem: App do Tutor"
                          : "Aguardando chegada"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPickupPopoverOpen(false);
                          router.push(targetHref);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#7C4A21] hover:underline"
                      >
                        {data?.roles.canManageOpsAdmin ? "Check-out" : "Presença"}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => setIsPickupPopoverOpen((prev) => !prev)}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold shadow-md transition ${
            arrivedPickupNotices.length > 0
              ? "border-emerald-300 bg-emerald-50/95 text-emerald-950 hover:bg-emerald-100"
              : "border-amber-300 bg-[#FAF6F0]/95 text-[#3E2723] hover:bg-[#EFE6DA]"
          }`}
        >
          {arrivedPickupNotices.length > 0 ? (
            <MapPinCheck className="h-3.5 w-3.5 text-emerald-700" />
          ) : (
            <Car className="h-3.5 w-3.5 text-amber-800" />
          )}
          <span className="max-w-[220px] truncate">
            {arrivedPickupNotices.length > 0
              ? arrivedPickupNotices.length === 1
                ? `Portaria: ${arrivedPickupNotices[0].dogNames.join(" + ")} chegou`
                : `Portaria: ${arrivedPickupNotices.length} tutores aguardando`
              : activePickupNotices.length === 1
                ? `Retirada (${activePickupNotices[0].estimatedTime || "a caminho"}): ${activePickupNotices[0].dogNames.join(" + ")}`
                : `${activePickupNotices.length} tutores a caminho`}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${
              isPickupPopoverOpen ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>
    ) : null;

  const arrivedToastElement =
    arrivedToast && !pathname.startsWith("/dashboard/tv") ? (
      <div className="fixed bottom-16 left-4 z-40 w-[calc(100vw-2rem)] max-w-xs rounded-2xl border border-emerald-300 bg-[#FFFFFF] p-3.5 shadow-xl lg:left-72 print:hidden">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <MapPinCheck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-emerald-900">
                Tutor na portaria
              </p>
              <p className="truncate text-xs font-semibold text-[#3E2723]">
                {arrivedToast.dogNames.join(" + ")} • {arrivedToast.tutorName}
              </p>
              <p className="text-[11px] text-[#6D4C41]">
                {arrivedToast.arrivedSource === "STAFF_RECEPTION"
                  ? "Informado pela Recepção"
                  : "Confirmado pelo App"}
                {arrivedToast.arrivedAtGateAt
                  ? ` às ${formatTimeSP(arrivedToast.arrivedAtGateAt)}`
                  : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setArrivedToast(null)}
            aria-label="Fechar aviso de portaria"
            className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    ) : null;

  const topRightToastsElement =
    unreadMessageToast || bathRequestToast || hotelRequestToast ? (
      <div className="fixed top-4 right-4 z-40 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 print:hidden">
        {bathRequestToast ? (
          <div className="rounded-2xl border border-[#7C4A21]/30 bg-[#FFFFFF] p-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                  <Bath className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#3E2723]">
                    Nova solicitação de banho
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#6D4C41]">
                    {bathRequestToast.dogName} ({bathRequestToast.tutorName}) —{" "}
                    {bathRequestToast.serviceName} para{" "}
                    {formatShortDateBR(bathRequestToast.scheduledDate)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBathRequestToast(null)}
                aria-label="Fechar notificação de banho"
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setBathRequestToast(null)}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  setBathRequestToast(null);
                  router.push("/dashboard/pedidos?tab=banhos");
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
              >
                Aprovar em Pedidos
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {hotelRequestToast ? (
          <div className="rounded-2xl border border-[#7C4A21]/30 bg-[#FFFFFF] p-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                  <BedDouble className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#3E2723]">
                    Nova reserva de hotel
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#6D4C41]">
                    {hotelRequestToast.dogName} ({hotelRequestToast.tutorName}) — Check-in para{" "}
                    {formatShortDateBR(hotelRequestToast.checkInDate)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHotelRequestToast(null)}
                aria-label="Fechar notificação de hotel"
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setHotelRequestToast(null)}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  setHotelRequestToast(null);
                  router.push("/dashboard/pedidos?tab=hotel");
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
              >
                Aprovar em Pedidos
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {replacementRequestToast ? (
          <div className="rounded-2xl border border-[#7C4A21]/30 bg-[#FFFFFF] p-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#3E2723]">
                    Nova solicitação de reposição
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#6D4C41]">
                    {replacementRequestToast.dogName} ({replacementRequestToast.tutorName}) — Para{" "}
                    {formatShortDateBR(replacementRequestToast.requestedDate)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplacementRequestToast(null)}
                aria-label="Fechar notificação de reposição"
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplacementRequestToast(null)}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  setReplacementRequestToast(null);
                  router.push("/dashboard/pedidos?tab=reposicoes");
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
              >
                Ver em Pedidos
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {coTutorRequestToast ? (
          <div className="rounded-2xl border border-[#7C4A21]/30 bg-[#FFFFFF] p-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#3E2723]">
                    Nova solicitação de co-tutor
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#6D4C41]">
                    {coTutorRequestToast.fullName} ({coTutorRequestToast.relationship}) — Solicitado por {coTutorRequestToast.tutorName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCoTutorRequestToast(null)}
                aria-label="Fechar notificação de co-tutor"
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCoTutorRequestToast(null)}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  setCoTutorRequestToast(null);
                  router.push("/dashboard/pedidos?tab=cotutores");
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
              >
                Ver em Pedidos
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {unreadMessageToast ? (
          <div className="rounded-2xl border border-[#7C4A21]/30 bg-[#FFFFFF] p-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-[#3E2723]">
                      Nova mensagem de {unreadMessageToast.latest.tutorName}
                    </p>
                    {unreadMessageToast.count > 1 ? (
                      <span className="shrink-0 rounded-full bg-[#7C4A21] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                        +{unreadMessageToast.count - 1}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#6D4C41]">
                    {unreadMessageToast.latest.preview}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => silenceKeys([`msg:${unreadMessageToast.latest.id}`])}
                aria-label="Fechar notificação"
                className="cursor-pointer rounded-lg p-1 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => silenceKeys([`msg:${unreadMessageToast.latest.id}`])}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetTutorId = unreadMessageToast.latest.tutorId;
                  silenceKeys([`msg:${unreadMessageToast.latest.id}`]);
                  router.push(`/dashboard/mensagens?tutorId=${targetTutorId}`);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
              >
                Abrir Conversa
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    ) : null;

  if (!activeAlert) {
    return (
      <>
        {topRightToastsElement}
        {arrivedToastElement}
        {pickupPillElement}
      </>
    );
  }

  // 1) POP-UP CRÍTICO VERMELHO — ADMIN MEDICAÇÃO ATRASADA
  if (activeAlert.kind === "admin-medication") {
    const primary = activeAlert.primary;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs print:hidden">
        <div className="w-full max-w-lg rounded-2xl border-2 border-red-600 bg-[#FFFFFF] p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
                <AlertOctagon className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-red-700">
                  Escalonamento Crítico • Admin
                </p>
                <h3 className="text-lg font-bold text-[#3E2723]">
                  Medicação em Atraso
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                silenceKeys(activeAlert.items.map((m) => `adm-med:${m.id}`))
              }
              aria-label="Fechar alerta"
              className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-950">
            ALERTA DE MEDICAÇÃO ATRASADA (+{primary.overdueMinutes} min):{" "}
            <strong>{primary.dogName}</strong> —{" "}
            <strong>{primary.medicationName}</strong> previsto às{" "}
            <strong>{primary.scheduledTime}</strong> ainda não foi marcado como
            dado!
          </div>

          {activeAlert.items.length > 1 ? (
            <div className="mt-3 max-h-32 space-y-1 overflow-y-auto rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] p-3 text-xs text-[#3E2723]">
              <p className="font-semibold text-red-800">
                Outras doses em atraso ({activeAlert.items.length - 1}):
              </p>
              {activeAlert.items.slice(1).map((item) => (
                <p key={item.id}>
                  • <strong>{item.dogName}</strong> — {item.medicationName} (
                  {item.scheduledTime}, +{item.overdueMinutes} min)
                </p>
              ))}
            </div>
          ) : null}

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                silenceKeys(activeAlert.items.map((m) => `adm-med:${m.id}`))
              }
              className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
            >
              Dispensar agora
            </button>
            <button
              type="button"
              onClick={() => {
                silenceKeys(activeAlert.items.map((m) => `adm-med:${m.id}`));
                router.push("/dashboard/medicacao");
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              Ir para Medicação
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2) POP-UP DE ALERTA — ADMIN REFEIÇÃO ATRASADA
  if (activeAlert.kind === "admin-meal") {
    const primary = activeAlert.primary;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs print:hidden">
        <div className="w-full max-w-lg rounded-2xl border-2 border-amber-500 bg-[#FFFFFF] p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                <BellRing className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  Alerta para Admin • Refeição Pendente
                </p>
                <h3 className="text-lg font-bold text-[#3E2723]">
                  {primary.mealLabel} com atraso (+{primary.overdueMinutes} min)
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                silenceKeys(activeAlert.items.map((m) => `adm-meal:${m.key}`))
              }
              aria-label="Fechar alerta"
              className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-3 text-sm text-[#3E2723]">
            Horário previsto às <strong>{primary.scheduledTime}</strong>. Os
            seguintes cães presentes ainda estão sem registro de{" "}
            <strong>{primary.mealLabel}</strong>:
          </p>

          <div className="mt-3 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] p-3">
            {primary.pendingDogs.map((d) => (
              <span
                key={d.attendanceId}
                className="rounded-full border border-[#DFD2C0] bg-white px-2.5 py-1 text-xs font-semibold text-[#3E2723]"
              >
                {d.dogName}
              </span>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                silenceKeys(activeAlert.items.map((m) => `adm-meal:${m.key}`))
              }
              className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
            >
              Dispensar agora
            </button>
            <button
              type="button"
              onClick={() => {
                silenceKeys(activeAlert.items.map((m) => `adm-meal:${m.key}`));
                router.push(
                  `/dashboard/alimentacao?refeicao=${primary.meal}`
                );
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-5 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
            >
              Abrir Alimentação
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3) POP-UP MONITOR — HORA DA MEDICAÇÃO
  if (activeAlert.kind === "monitor-medication") {
    const primary = activeAlert.primary;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs print:hidden">
        <div className="w-full max-w-md rounded-2xl border-2 border-[#7C4A21] bg-[#FFFFFF] p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                <Pill className="h-5 w-5" />
              </div>
              <div>
                <p className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#7C4A21]">
                  <Volume2 className="h-3.5 w-3.5" />
                  Hora da Medicação
                </p>
                <h3 className="text-lg font-semibold text-[#3E2723]">
                  {primary.dogName} • {primary.scheduledTime}
                </h3>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-3.5 text-sm text-[#3E2723]">
            <p className="font-semibold text-[#7C4A21]">
              {primary.medicationName}
            </p>
            <p className="mt-0.5 text-xs text-[#6D4C41]">
              {primary.formLabel} • Dosagem: <strong>{primary.dosage}</strong>
            </p>
            {activeAlert.items.length > 1 ? (
              <p className="mt-2 text-xs font-medium text-[#7C4A21]">
                + {activeAlert.items.length - 1} outra(s) dose(s) aguardando
                aplicação.
              </p>
            ) : null}
          </div>

          <p className="mt-3 text-xs text-[#6D4C41]">
            Abrindo a aba de Medicação automaticamente em{" "}
            <strong className="text-[#7C4A21]">{countdown}s</strong>...
          </p>

          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                silenceKeys(activeAlert.items.map((m) => `mon-med:${m.id}`))
              }
              className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
            >
              Ficar aqui
            </button>
            <button
              type="button"
              onClick={() => {
                silenceKeys(activeAlert.items.map((m) => `mon-med:${m.id}`));
                router.push("/dashboard/medicacao");
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
            >
              Abrir Medicação Agora
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4) POP-UP MONITOR — HORA DA REFEIÇÃO
  const mealAlert = activeAlert.primary;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs print:hidden">
      <div className="w-full max-w-md rounded-2xl border-2 border-[#7C4A21] bg-[#FFFFFF] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
              <Utensils className="h-5 w-5" />
            </div>
            <div>
              <p className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#7C4A21]">
                <Volume2 className="h-3.5 w-3.5" />
                Hora da Refeição
              </p>
              <h3 className="text-lg font-semibold text-[#3E2723]">
                {mealAlert.mealLabel} ({mealAlert.scheduledTime})
              </h3>
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-3.5 text-sm text-[#3E2723]">
          <p className="font-medium">
            <strong>{mealAlert.pendingDogs.length}</strong>{" "}
            {mealAlert.pendingDogs.length === 1
              ? "cão presente aguarda"
              : "cães presentes aguardam"}{" "}
            o registro de {mealAlert.mealLabel}.
          </p>
        </div>

        <p className="mt-3 text-xs text-[#6D4C41]">
          Abrindo a aba de Alimentação automaticamente em{" "}
          <strong className="text-[#7C4A21]">{countdown}s</strong>...
        </p>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => silenceKeys([`mon-meal:${mealAlert.key}`])}
            className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
          >
            Ficar aqui
          </button>
          <button
            type="button"
            onClick={() => {
              silenceKeys([`mon-meal:${mealAlert.key}`]);
              router.push(
                `/dashboard/alimentacao?refeicao=${mealAlert.meal}`
              );
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
          >
            Abrir Alimentação Agora
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
