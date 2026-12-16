"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  Calendar,
  CalendarDays,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Dog as DogIcon,
  FileText,
  MapPinCheck,
  Pill,
  Plus,
  Sun,
  UserX,
} from "lucide-react";
import type { AttendanceModality, AttendanceStatus } from "@prisma/client";
import { markAbsentAction } from "@/app/actions/attendance-actions";
import { dismissPickupNoticeAction } from "@/app/actions/pickup-actions";
import { CheckinSheetModal } from "@/components/attendance/checkin-sheet-modal";
import { CheckoutConfirmationModal } from "@/components/attendance/checkout-confirmation-modal";
import { ATTENDANCE_MODALITY_LABELS } from "@/lib/constants";
import { formatDateBR, formatShortDateBR, formatTimeSP } from "@/lib/date";

export interface PresenceItem {
  key: string;
  attendanceId: string | null;
  dogId: string;
  dogName: string;
  dogBreed: string;
  dogPhotoUrl: string | null;
  tutorName: string;
  tutorPhone: string;
  modality: AttendanceModality;
  status: AttendanceStatus;
  date: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  medicationCount: number;
  belongingsCount: number;
  checkoutBelongingsConfirmed: boolean;
  isCarryOverHotel?: boolean;
}

export interface PeriodDaySummary {
  date: string;
  daycareCount: number;
  hotelCount: number;
}

export interface PresencePickupNoticeItem {
  id: string;
  tutorName: string;
  tutorPhone: string;
  estimatedTime: string | null;
  arrivedAtGate: boolean;
  arrivedAtGateAt: string | null;
  viaGps: boolean;
  arrivedSource: string | null;
  createdAt: string;
  dogs: {
    id: string;
    name: string;
    presentAttendanceId: string | null;
  }[];
}

interface PresenceClientProps {
  selectedDate: string;
  activeView: "daily" | "weekly" | "monthly";
  maxDaycareCapacity: number;
  maxHotelCapacity: number;
  dailyItems: PresenceItem[];
  periodSummaries: PeriodDaySummary[];
  activePickupNotices: PresencePickupNoticeItem[];
  canManageOpsAdmin: boolean;
}

type DailyFilter = "ALL" | "HOTEL" | "DAYCARE";

export function PresenceClient({
  selectedDate,
  activeView,
  maxDaycareCapacity,
  maxHotelCapacity,
  dailyItems,
  periodSummaries,
  activePickupNotices,
  canManageOpsAdmin,
}: PresenceClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [arrivingDogId, setArrivingDogId] = useState<string | null>(null);
  const [filter, setFilter] = useState<DailyFilter>("ALL");
  const [sheetAttendanceId, setSheetAttendanceId] = useState<string | null>(
    null
  );
  const [checkoutAttendanceId, setCheckoutAttendanceId] = useState<
    string | null
  >(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const presentItems = useMemo(
    () => dailyItems.filter((i) => i.status === "PRESENT"),
    [dailyItems]
  );
  const checkedOutItems = useMemo(
    () => dailyItems.filter((i) => i.status === "CHECKED_OUT"),
    [dailyItems]
  );
  const expectedItems = useMemo(
    () => dailyItems.filter((i) => i.status === "EXPECTED"),
    [dailyItems]
  );
  const absentItems = useMemo(
    () => dailyItems.filter((i) => i.status === "ABSENT"),
    [dailyItems]
  );

  const hotelActiveOrDone = useMemo(
    () =>
      [...presentItems, ...checkedOutItems].filter(
        (i) => i.modality === "HOTEL"
      ),
    [presentItems, checkedOutItems]
  );

  const daycareActiveOrDone = useMemo(
    () =>
      [...presentItems, ...checkedOutItems].filter(
        (i) => i.modality !== "HOTEL"
      ),
    [presentItems, checkedOutItems]
  );

  const presentHotelCount = useMemo(
    () => presentItems.filter((i) => i.modality === "HOTEL").length,
    [presentItems]
  );
  const presentDaycareCount = useMemo(
    () => presentItems.filter((i) => i.modality !== "HOTEL").length,
    [presentItems]
  );

  const totalTabCount = hotelActiveOrDone.length + daycareActiveOrDone.length;

  function navigateWith(nextDate: string, nextView: "daily" | "weekly" | "monthly") {
    router.push(`/dashboard/presenca?date=${nextDate}&view=${nextView}`);
  }

  function handleMarkAbsent(item: PresenceItem) {
    startTransition(async () => {
      const res = await markAbsentAction({
        dogId: item.dogId,
        date: selectedDate,
        modality: item.modality,
      });
      if (res.ok) {
        setFeedback(res.message);
        router.refresh();
      }
    });
  }

  function handleDismissPickupNotice(noticeId: string) {
    startTransition(async () => {
      const res = await dismissPickupNoticeAction(noticeId);
      if (res.ok) {
        setFeedback(res.message);
        router.refresh();
        window.dispatchEvent(new CustomEvent("petflow-alerts-refresh"));
      }
    });
  }

  async function handleStaffArrived(item: PresenceItem) {
    setArrivingDogId(item.dogId);
    try {
      const res = await fetch("/api/pickup-notices/staff-arrived", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dogId: item.dogId,
          attendanceId: item.attendanceId ?? undefined,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string; dogName?: string };
      if (!res.ok || !body.ok) {
        setFeedback(body.error ?? "Não foi possível registrar a chegada do tutor.");
        return;
      }
      setFeedback(`Chegada na portaria registrada para ${body.dogName ?? item.dogName}!`);
      router.refresh();
      window.dispatchEvent(new CustomEvent("petflow-alerts-refresh"));
    } catch {
      setFeedback("Erro de conexão ao registrar chegada na portaria.");
    } finally {
      setArrivingDogId(null);
    }
  }

  const pickupNoticeByDogId = useMemo(() => {
    const map = new Map<string, PresencePickupNoticeItem>();
    for (const notice of activePickupNotices) {
      for (const dog of notice.dogs) {
        if (!map.has(dog.id)) {
          map.set(dog.id, notice);
        }
      }
    }
    return map;
  }, [activePickupNotices]);

  function renderAttendanceCard(item: PresenceItem) {
    const isHotel = item.modality === "HOTEL";
    const isPresent = item.status === "PRESENT";
    const isCheckedOut = item.status === "CHECKED_OUT";
    const activeNotice = isPresent ? pickupNoticeByDogId.get(item.dogId) : undefined;

    const cardClasses = isPresent
      ? isHotel
        ? "bg-amber-50/90 border-2 border-amber-400 border-l-8 border-l-amber-600"
        : "bg-emerald-50/70 border border-emerald-200 border-l-4 border-l-emerald-500"
      : "bg-white border border-[#E6D9C8] opacity-90";

    const modalityBadge = isHotel ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
        HOTEL
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
        {isCheckedOut
          ? `Creche • ${ATTENDANCE_MODALITY_LABELS[item.modality] ?? item.modality}`
          : ATTENDANCE_MODALITY_LABELS[item.modality] ?? item.modality}
      </span>
    );

    const checkInLabel = item.isCarryOverHotel
      ? `${formatShortDateBR(item.date)} ${formatTimeSP(item.checkInAt)}`
      : formatTimeSP(item.checkInAt);

    return (
      <div
        key={item.key}
        className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4 shadow-xs transition ${cardClasses}`}
      >
        {/* Esquerda: Avatar + Nome clicável + Tutor */}
        <div className="flex min-w-0 items-center gap-3.5">
          {item.dogPhotoUrl ? (
            <Image
              src={item.dogPhotoUrl}
              alt={item.dogName}
              width={48}
              height={48}
              unoptimized
              className="h-12 w-12 shrink-0 rounded-full border border-[#E6D9C8] object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E6D9C8] bg-white text-[#7C4A21]">
              <DogIcon className="h-6 w-6" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {item.attendanceId ? (
                <button
                  type="button"
                  onClick={() => setSheetAttendanceId(item.attendanceId)}
                  className="cursor-pointer text-left text-base font-semibold text-[#3E2723] hover:underline"
                >
                  {item.dogName}
                </button>
              ) : (
                <span className="text-base font-semibold text-[#3E2723]">
                  {item.dogName}
                </span>
              )}
              {modalityBadge}
              {item.medicationCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0] px-2 py-0.5 text-[11px] font-semibold text-[#7C4A21]">
                  <Pill className="h-3 w-3" />
                  {item.medicationCount} remédio(s)
                </span>
              ) : null}
            </div>
            <p className="text-xs text-[#6D4C41]">
              {item.dogBreed} • Tutor: {item.tutorName || "Não informado"}
              {item.belongingsCount > 0
                ? ` • ${item.belongingsCount} pertence(s)`
                : ""}
            </p>
          </div>
        </div>

        {/* Direita: Status + Ações */}
        <div className="flex flex-wrap items-center gap-2">
          {isPresent && activeNotice ? (
            activeNotice.arrivedAtGate ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-900">
                <MapPinCheck className="h-3.5 w-3.5 text-emerald-700" />
                Na portaria • {formatTimeSP(activeNotice.arrivedAtGateAt)} (
                {activeNotice.arrivedSource === "STAFF_RECEPTION" ? "Recepção" : "App"})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-950">
                <Car className="h-3.5 w-3.5 text-amber-800" />
                A caminho • {activeNotice.estimatedTime || "Em breve"}
              </span>
            )
          ) : null}

          {isPresent ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                isHotel
                  ? "bg-amber-600 text-white"
                  : "bg-emerald-600 text-white"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {isHotel ? "No Hotel" : "Na creche"} • Entrada {checkInLabel}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#6D4C41]">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              Saída {formatTimeSP(item.checkOutAt)}
            </span>
          )}

          {item.attendanceId ? (
            <button
              type="button"
              onClick={() => setSheetAttendanceId(item.attendanceId)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0]"
            >
              <FileText className="h-3.5 w-3.5 text-[#7C4A21]" />
              Ficha Check-in
            </button>
          ) : null}

          {item.status === "PRESENT" &&
          item.checkInAt !== null &&
          item.attendanceId ? (
            <>
              {canManageOpsAdmin && !activeNotice?.arrivedAtGate ? (
                <button
                  type="button"
                  disabled={arrivingDogId === item.dogId || isPending}
                  onClick={() => void handleStaffArrived(item)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-600/40 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-50"
                >
                  <MapPinCheck className="h-3.5 w-3.5 text-emerald-700" />
                  {arrivingDogId === item.dogId ? "Registrando..." : "Tutor chegou"}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setCheckoutAttendanceId(item.attendanceId)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#653B19]"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Check-out
              </button>
            </>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho & Controles */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#3E2723]">
            Presença do Dia
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Acompanhamento em tempo real de Hotel e Creche •{" "}
            {formatDateBR(selectedDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                navigateWith(e.target.value, activeView);
              }
            }}
            className="rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
          />

          <div className="inline-flex rounded-xl border border-[#DFD2C0] bg-white p-1">
            {(
              [
                { id: "daily", label: "Diária" },
                { id: "weekly", label: "Semanal" },
                { id: "monthly", label: "Mensal" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateWith(selectedDate, tab.id)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeView === tab.id
                    ? "bg-[#7C4A21] text-white"
                    : "text-[#6D4C41] hover:bg-[#FAF6F0]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Link
            href={`/dashboard/checkin?date=${selectedDate}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#653B19] sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            + Novo Check-in
          </Link>
        </div>
      </div>

      {/* Banner de Portaria / Avisos de Retirada */}
      {activePickupNotices.length > 0 ? (
        <section className="space-y-2.5">
          {activePickupNotices.map((notice) => {
            const dogNames =
              notice.dogs.map((d) => d.name).join(" + ") || "Cão vinculado";
            const presentDogs = notice.dogs.filter(
              (d): d is typeof d & { presentAttendanceId: string } =>
                Boolean(d.presentAttendanceId)
            );

            return (
              <div
                key={notice.id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 p-4 shadow-sm ${
                  notice.arrivedAtGate
                    ? "border-emerald-500 bg-gradient-to-r from-emerald-50 via-amber-50 to-emerald-50"
                    : "border-amber-400 bg-gradient-to-r from-sky-50 to-amber-50"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${
                      notice.arrivedAtGate ? "bg-emerald-600" : "bg-sky-600"
                    }`}
                  >
                    {notice.arrivedAtGate ? (
                      <MapPinCheck className="h-5 w-5" />
                    ) : (
                      <Car className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase text-white ${
                          notice.arrivedAtGate ? "bg-emerald-700" : "bg-sky-700"
                        }`}
                      >
                        {notice.arrivedAtGate
                          ? "CHEGOU NA PORTARIA"
                          : "A CAMINHO PARA RETIRAR"}
                      </span>
                      {notice.arrivedAtGate && notice.arrivedAtGateAt ? (
                        <span className="text-xs font-semibold text-emerald-900">
                          às {formatTimeSP(notice.arrivedAtGateAt)}
                        </span>
                      ) : null}
                      {!notice.arrivedAtGate && notice.estimatedTime ? (
                        <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                          {notice.estimatedTime}
                        </span>
                      ) : null}
                      {notice.arrivedAtGate ? (
                        notice.arrivedSource === "STAFF_RECEPTION" ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            Informado pela Recepção
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                            Confirmado pelo App
                          </span>
                        )
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm font-bold text-[#3E2723]">
                      {dogNames}{" "}
                      <span className="font-normal text-[#6D4C41]">
                        • Tutor: {notice.tutorName}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {presentDogs.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        setCheckoutAttendanceId(d.presentAttendanceId)
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Check-out {presentDogs.length > 1 ? d.name : ""}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleDismissPickupNotice(notice.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0] disabled:opacity-50"
                  >
                    Dispensar
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      {/* Cards de Lotação (Hotel vs Creche) */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-2xl border border-amber-300 bg-amber-50/80 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-600 text-white">
              <BedDouble className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                Lotação Hotel (no momento)
              </p>
              <p className="text-xl font-bold text-amber-950">
                {presentHotelCount}{" "}
                <span className="text-sm font-medium text-amber-800">
                  / {maxHotelCapacity} vagas
                </span>
              </p>
            </div>
          </div>
          <span className="rounded-full bg-amber-600 px-3 py-1 text-xs font-semibold text-white">
            {maxHotelCapacity > 0
              ? `${Math.min(100, Math.round((presentHotelCount / maxHotelCapacity) * 100))}%`
              : "0%"}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Sun className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                Lotação Creche (no momento)
              </p>
              <p className="text-xl font-bold text-emerald-950">
                {presentDaycareCount}{" "}
                <span className="text-sm font-medium text-emerald-800">
                  / {maxDaycareCapacity} vagas
                </span>
              </p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
            {maxDaycareCapacity > 0
              ? `${Math.min(100, Math.round((presentDaycareCount / maxDaycareCapacity) * 100))}%`
              : "0%"}
          </span>
        </div>
      </div>

      {feedback ? (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer text-emerald-800 underline"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {activeView === "daily" ? (
        <>
          {/* Filtros Rápidos */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter("ALL")}
              className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                filter === "ALL"
                  ? "border-[#7C4A21] bg-[#7C4A21] text-white"
                  : "border-[#DFD2C0] bg-white text-[#3E2723] hover:bg-[#FAF6F0]"
              }`}
            >
              Todos ({totalTabCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter("HOTEL")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                filter === "HOTEL"
                  ? "border-amber-600 bg-amber-600 text-white"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
              }`}
            >
              <BedDouble className="h-3.5 w-3.5" />
              Hotel ({hotelActiveOrDone.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("DAYCARE")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                filter === "DAYCARE"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Creche ({daycareActiveOrDone.length})
            </button>
          </div>

          {/* Seção 1: Hospedados no Hotel */}
          {(filter === "ALL" || filter === "HOTEL") &&
          hotelActiveOrDone.length > 0 ? (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <BedDouble className="h-5 w-5 text-amber-700" />
                <h3 className="text-base font-semibold text-[#3E2723]">
                  Hospedados no Hotel ({hotelActiveOrDone.length})
                </h3>
              </div>
              <div className="space-y-3">
                {hotelActiveOrDone.map(renderAttendanceCard)}
              </div>
            </section>
          ) : null}

          {/* Seção 2: Creche do Dia */}
          {(filter === "ALL" || filter === "DAYCARE") &&
          daycareActiveOrDone.length > 0 ? (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Sun className="h-5 w-5 text-emerald-700" />
                <h3 className="text-base font-semibold text-[#3E2723]">
                  Creche do Dia ({daycareActiveOrDone.length})
                </h3>
              </div>
              <div className="space-y-3">
                {daycareActiveOrDone.map(renderAttendanceCard)}
              </div>
            </section>
          ) : null}

          {totalTabCount === 0 ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-8 text-center">
              <DogIcon className="mx-auto h-9 w-9 text-[#8D6E63]" />
              <p className="mt-2 text-sm font-semibold text-[#3E2723]">
                Nenhum check-in registrado para esta data ainda.
              </p>
              <p className="mt-1 text-xs text-[#6D4C41]">
                Clique em &quot;+ Novo Check-in&quot; ou inicie a entrada dos cães esperados abaixo.
              </p>
            </div>
          ) : null}

          {/* Cães Esperados Hoje */}
          {expectedItems.length > 0 ? (
            <section className="space-y-3 border-t border-[#E6D9C8] pt-5">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#7C4A21]" />
                <h3 className="text-sm font-semibold uppercase tracking-wide text-[#6D4C41]">
                  Esperados para Hoje ({expectedItems.length})
                </h3>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {expectedItems.map((item) => (
                  <div
                    key={item.key}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6D9C8] bg-white p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#3E2723]">
                          {item.dogName}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.modality === "HOTEL"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-[#FAF6F0] text-[#7C4A21]"
                          }`}
                        >
                          {item.modality === "HOTEL"
                            ? "Reserva Hotel"
                            : "Dia fixo"}
                        </span>
                      </div>
                      <p className="truncate text-xs text-[#6D4C41]">
                        {item.dogBreed} • {item.tutorName}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleMarkAbsent(item)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-semibold text-[#6D4C41] hover:bg-[#EFE6DA] disabled:opacity-50"
                      >
                        <UserX className="h-3.5 w-3.5" />
                        Registrar Falta
                      </button>
                      <Link
                        href={`/dashboard/checkin?dogId=${item.dogId}&date=${selectedDate}`}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
                      >
                        Fazer Check-in
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Faltas registradas */}
          {absentItems.length > 0 ? (
            <section className="space-y-2 border-t border-[#E6D9C8] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8D6E63]">
                Faltas Registradas ({absentItems.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                {absentItems.map((item) => (
                  <Link
                    key={item.key}
                    href={`/dashboard/checkin?dogId=${item.dogId}&date=${selectedDate}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#E6D9C8] bg-white px-3 py-1.5 text-xs text-[#6D4C41] hover:bg-[#FAF6F0]"
                  >
                    <span className="font-semibold text-[#3E2723]">
                      {item.dogName}
                    </span>
                    <span>• Falta (clique para dar entrada)</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : (
        /* Visão Semanal / Mensal */
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[#7C4A21]" />
            <h3 className="text-base font-semibold text-[#3E2723]">
              {activeView === "weekly"
                ? "Ocupação Semanal (Creche vs. Hotel)"
                : "Ocupação Mensal (Creche vs. Hotel)"}
            </h3>
          </div>

          <div
            className={`grid gap-3 ${
              activeView === "weekly"
                ? "sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7"
                : "sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
            }`}
          >
            {periodSummaries.map((day) => {
              const isSelected = day.date === selectedDate;
              const daycarePct =
                maxDaycareCapacity > 0
                  ? Math.min(
                      100,
                      Math.round((day.daycareCount / maxDaycareCapacity) * 100)
                    )
                  : 0;
              const hotelPct =
                maxHotelCapacity > 0
                  ? Math.min(
                      100,
                      Math.round((day.hotelCount / maxHotelCapacity) * 100)
                    )
                  : 0;

              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => navigateWith(day.date, "daily")}
                  className={`cursor-pointer rounded-2xl border p-3.5 text-left transition hover:border-[#7C4A21] ${
                    isSelected
                      ? "border-[#7C4A21] bg-[#FAF6F0] ring-1 ring-[#7C4A21]"
                      : "border-[#E6D9C8] bg-white"
                  }`}
                >
                  <p className="text-xs font-semibold text-[#3E2723]">
                    {formatDateBR(day.date)}
                  </p>

                  <div className="mt-2.5 space-y-2">
                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-amber-800">
                          Hotel
                        </span>
                        <span className="font-semibold text-amber-900">
                          {day.hotelCount}/{maxHotelCapacity}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-amber-100">
                        <div
                          className="h-full rounded-full bg-amber-600"
                          style={{ width: `${hotelPct}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-emerald-800">
                          Creche
                        </span>
                        <span className="font-semibold text-emerald-900">
                          {day.daycareCount}/{maxDaycareCapacity}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-emerald-100">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${daycarePct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Modal Completo da Ficha de Check-in */}
      <CheckinSheetModal
        attendanceId={sheetAttendanceId}
        onClose={() => setSheetAttendanceId(null)}
        onUpdated={() => router.refresh()}
      />

      {/* Modal Compartilhado de Check-out com De Acordo */}
      <CheckoutConfirmationModal
        attendanceId={checkoutAttendanceId}
        onClose={() => setCheckoutAttendanceId(null)}
        onCompleted={(msg) => {
          setCheckoutAttendanceId(null);
          setFeedback(msg);
          router.refresh();
        }}
      />
    </div>
  );
}
