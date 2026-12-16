"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Bath,
  BedDouble,
  Cake,
  Car,
  CheckCircle2,
  Clock,
  Dog as DogIcon,
  MapPinCheck,
  Maximize2,
  Minimize2,
  PawPrint,
  Pill,
  Sun,
  Utensils,
  Volume2,
  VolumeX,
} from "lucide-react";
import { dismissPickupNoticeAction } from "@/app/actions/pickup-actions";
import { formatTimeSP } from "@/lib/date";
import type { TvPresentDogItem, TvStatusPayload } from "@/lib/tv-data";

interface TvModeClientProps {
  initialData: TvStatusPayload;
}

const POLL_INTERVAL_MS = 15_000;

function playTvAlertChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, offset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.12, now + offset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + duration);
    };

    playTone(587.33, 0, 0.18);
    playTone(783.99, 0.14, 0.18);
    playTone(1046.5, 0.28, 0.28);

    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 800);
  } catch {
    // Navegador pode bloquear áudio até a primeira interação
  }
}

function getSaoPauloClockParts(date: Date): { time: string; dateLabel: string } {
  const time = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);

  const dateLabel = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
  }).format(date);

  return { time, dateLabel };
}

export function TvModeClient({ initialData }: TvModeClientProps) {
  const [data, setData] = useState<TvStatusPayload>(initialData);
  const [clock, setClock] = useState<{ time: string; dateLabel: string }>(() =>
    getSaoPauloClockParts(new Date())
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isPending, startTransition] = useTransition();

  const knownAlertSignatureRef = useRef<Set<string>>(
    new Set([
      ...initialData.pickupNotices.map(
        (n) => `pickup:${n.id}:${n.arrivedAtGate ? "gate" : "way"}`
      ),
      ...initialData.bathCalls.map((b) => `bath:${b.id}`),
    ])
  );

  const fetchStatus = useCallback(async () => {
    if (
      typeof document !== "undefined" &&
      document.visibilityState !== "visible"
    ) {
      return;
    }

    try {
      const res = await fetch("/api/tv/status", { cache: "no-store" });
      if (!res.ok) return;
      const next = (await res.json()) as TvStatusPayload;

      const nextKeys = [
        ...next.pickupNotices.map(
          (n) => `pickup:${n.id}:${n.arrivedAtGate ? "gate" : "way"}`
        ),
        ...next.bathCalls.map((b) => `bath:${b.id}`),
      ];

      const hasNewAlert = nextKeys.some(
        (key) => !knownAlertSignatureRef.current.has(key)
      );
      knownAlertSignatureRef.current = new Set(nextKeys);

      if (hasNewAlert && soundEnabled) {
        playTvAlertChime();
      }

      setData(next);
    } catch {
      // Silencia falha transitória de rede no polling da TV
    }
  }, [soundEnabled]);

  useEffect(() => {
    const clockId = window.setInterval(() => {
      setClock(getSaoPauloClockParts(new Date()));
    }, 1000);

    return () => window.clearInterval(clockId);
  }, []);

  useEffect(() => {
    const pollId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchStatus();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchStatus();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(pollId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [fetchStatus]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  async function toggleFullscreen() {
    if (typeof document === "undefined") return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignora caso navegador/TV Stick bloqueie fullscreen programático
    }
  }

  function handleToggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      playTvAlertChime();
    }
  }

  function handleDismissNotice(id: string) {
    startTransition(async () => {
      const res = await dismissPickupNoticeAction(id);
      if (res.ok) {
        setData((prev) => ({
          ...prev,
          pickupNotices: prev.pickupNotices.filter((n) => n.id !== id),
        }));
        void fetchStatus();
      }
    });
  }

  function renderPresentDogCard(dog: TvPresentDogItem) {
    return (
      <div
        key={dog.attendanceId}
        className={`flex items-center gap-3 rounded-2xl border p-3.5 shadow-xs ${
          dog.isHotel
            ? "border-2 border-amber-400 border-l-8 border-l-amber-600 bg-amber-50/90"
            : "border border-emerald-200 border-l-4 border-l-emerald-600 bg-emerald-50/75"
        }`}
      >
        {dog.dogPhotoUrl ? (
          <Image
            src={dog.dogPhotoUrl}
            alt={dog.dogName}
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

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h4 className="flex items-center gap-1.5 truncate text-base font-bold text-[#3E2723]">
              <span className="truncate">{dog.dogName}</span>
              {dog.isBirthdayToday ? (
                <span
                  title={`Aniversário hoje (${dog.turningAge ?? 0} anos)!`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#7C4A21] px-2 py-0.5 text-[10px] font-bold text-white"
                >
                  <Cake className="h-3 w-3" />
                  {dog.turningAge ? `${dog.turningAge}a` : "Hoje!"}
                </span>
              ) : null}
            </h4>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                dog.isHotel
                  ? "bg-amber-600 text-white"
                  : "bg-emerald-600 text-white"
              }`}
            >
              {dog.isHotel ? "HOTEL" : "CRECHE"}
            </span>
          </div>
          <p className="truncate text-xs font-medium text-[#6D4C41]">
            {dog.dogBreed} • Tutor: {dog.tutorName}
          </p>
          <p className="mt-0.5 text-[11px] text-[#8D6E63]">
            Entrada às {formatTimeSP(dog.checkInAt)}
            {!dog.isHotel && dog.modalityLabel !== "Dia fixo"
              ? ` • ${dog.modalityLabel}`
              : ""}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#3E2723]">
      {/* Cabeçalho Limpo da TV */}
      <header className="border-b border-[#E6D9C8] bg-[#FFFFFF] px-4 py-3 shadow-xs sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {data.tenantLogoUrl ? (
              <Image
                src={data.tenantLogoUrl}
                alt={data.tenantName}
                width={160}
                height={56}
                unoptimized
                className="h-12 w-auto max-w-[160px] object-contain"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                <PawPrint className="h-6 w-6" />
              </div>
            )}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                Modo TV do Pátio • {data.tenantName}
              </p>
              <h1 className="text-lg font-bold text-[#3E2723] sm:text-xl">
                {data.branchName}
              </h1>
            </div>
          </div>

          {/* Contador Consolidado + Relógio */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] px-4 py-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
                Em Pátio
              </p>
              <p className="text-base font-bold text-[#3E2723] sm:text-lg">
                Em Pátio: {data.counts.totalPresent}{" "}
                <span className="text-sm font-semibold text-[#7C4A21]">
                  ({data.counts.hotelPresent} Hotel •{" "}
                  {data.counts.daycarePresent} Creche)
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-[#E6D9C8] bg-[#3E2723] px-4 py-2 text-right text-white">
              <p className="font-mono text-xl font-bold leading-tight tracking-wider sm:text-2xl">
                {clock.time}
              </p>
              <p className="text-[11px] capitalize text-[#F3D5B5]">
                {clock.dateLabel}
              </p>
            </div>
          </div>

          {/* Controles da TV */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSound}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                soundEnabled
                  ? "border-[#7C4A21] bg-[#FAF6F0] text-[#7C4A21]"
                  : "border-[#DFD2C0] bg-white text-[#6D4C41]"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              {soundEnabled ? "Som Ligado" : "Mudo"}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-xs font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4 text-[#7C4A21]" />
              ) : (
                <Maximize2 className="h-4 w-4 text-[#7C4A21]" />
              )}
              {isFullscreen ? "Sair Tela Cheia" : "Tela Cheia"}
            </button>

            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar ao Painel
            </Link>
          </div>
        </div>
      </header>

      {data.todayBirthdayDogs && data.todayBirthdayDogs.length > 0 ? (
        <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm font-semibold text-[#3E2723]">
            <Cake className="h-4 w-4 text-[#7C4A21]" />
            {data.todayBirthdayDogs.map((b) => (
              <span key={b.dogId}>
                🎉 Hoje é aniversário do(a) <strong>{b.dogName}</strong> (
                {b.turningAge} {b.turningAge === 1 ? "ano" : "anos"})!
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <main className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
        {/* Faixa Prioritária 1 — Alertas de Portaria & Retirada */}
        {data.pickupNotices.length > 0 ? (
          <section className="space-y-3">
            {data.pickupNotices.map((notice) => {
              const dogNames =
                notice.dogs.length > 0
                  ? notice.dogs.map((d) => d.name).join(" + ")
                  : "Cão vinculado";

              if (notice.arrivedAtGate) {
                return (
                  <div
                    key={notice.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-emerald-500 bg-gradient-to-r from-emerald-50 via-amber-50 to-emerald-50 p-5 shadow-md ring-4 ring-emerald-200/70 animate-pulse"
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
                        <MapPinCheck className="h-7 w-7" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-white">
                            CHEGOU NA PORTARIA
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                            <Clock className="h-3.5 w-3.5" />
                            {formatTimeSP(notice.arrivedAtGateAt)}
                          </span>
                          {notice.arrivedSource === "STAFF_RECEPTION" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                              Informado pela Recepção
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Confirmado pelo App
                            </span>
                          )}
                        </div>
                        <h2 className="mt-1.5 text-2xl font-extrabold text-[#3E2723]">
                          {dogNames}
                        </h2>
                        <p className="text-sm font-semibold text-[#5D4037]">
                          Tutor: {notice.tutorName}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDismissNotice(notice.id)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      Entregue / Dispensar
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={notice.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-sky-50 to-amber-50 p-4 shadow-sm"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-white">
                      <Car className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-sky-700 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
                          A CAMINHO PARA RETIRAR
                        </span>
                        {notice.estimatedTime ? (
                          <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                            Previsão: {notice.estimatedTime}
                          </span>
                        ) : null}
                      </div>
                      <h2 className="mt-1 text-xl font-bold text-[#3E2723]">
                        {dogNames}
                      </h2>
                      <p className="text-sm font-medium text-[#5D4037]">
                        Tutor: {notice.tutorName} • Avisado às{" "}
                        {formatTimeSP(notice.createdAt)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleDismissNotice(notice.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0] disabled:opacity-50"
                  >
                    Dispensar
                  </button>
                </div>
              );
            })}
          </section>
        ) : null}

        {/* Faixa Prioritária 2 — Chamados do Banho na TV */}
        {data.bathCalls.length > 0 ? (
          <section className="space-y-3">
            {data.bathCalls.map((call) => (
              <div
                key={call.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[#7C4A21] bg-[#FFF4E5] p-5 shadow-md"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#7C4A21] text-white">
                    <Bath className="h-7 w-7" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#7C4A21] px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-white">
                        CHAMADA DO BANHO
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#7C4A21] border border-[#E6D9C8]">
                        {call.serviceType}
                      </span>
                      {call.calledToTvAt ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6D4C41]">
                          <Clock className="h-3.5 w-3.5" />
                          Chamado às {formatTimeSP(call.calledToTvAt)}
                        </span>
                      ) : null}
                    </div>
                    <h2 className="mt-1 text-xl font-extrabold text-[#3E2723] sm:text-2xl">
                      CHAMADA DO BANHO: Traga {call.dogName} ({call.dogBreed})
                      para o banho!
                    </h2>
                    <p className="text-xs font-medium text-[#6D4C41]">
                      Tutor: {call.tutorName} • Desaparece automaticamente ao
                      iniciar o banho na Agenda de Banhos.
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </section>
        ) : null}

        {/* Grade Principal: Cães Presentes + Próximas Rotinas */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Esquerda (8 colunas): Cães Presentes Agora */}
          <div className="space-y-6 lg:col-span-8">
            {/* HOTEL */}
            <section className="rounded-2xl border border-amber-300 bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white">
                    <BedDouble className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#3E2723]">
                      HOTEL ({data.presentHotelDogs.length})
                    </h2>
                    <p className="text-xs text-[#6D4C41]">
                      Hóspedes presentes na unidade agora
                    </p>
                  </div>
                </div>
              </div>

              {data.presentHotelDogs.length === 0 ? (
                <p className="rounded-xl bg-[#FAF6F0] px-4 py-3 text-sm text-[#6D4C41]">
                  Nenhum cão hospedado no Hotel no momento.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.presentHotelDogs.map(renderPresentDogCard)}
                </div>
              )}
            </section>

            {/* CRECHE */}
            <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                    <Sun className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#3E2723]">
                      CRECHE ({data.presentDaycareDogs.length})
                    </h2>
                    <p className="text-xs text-[#6D4C41]">
                      Cães de creche presentes no pátio agora
                    </p>
                  </div>
                </div>
              </div>

              {data.presentDaycareDogs.length === 0 ? (
                <p className="rounded-xl bg-[#FAF6F0] px-4 py-3 text-sm text-[#6D4C41]">
                  Nenhum cão de creche no pátio no momento.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.presentDaycareDogs.map(renderPresentDogCard)}
                </div>
              )}
            </section>
          </div>

          {/* Direita (4 colunas): Próximas Medicações & Horários de Refeição */}
          <div className="space-y-6 lg:col-span-4">
            {/* Próximas Medicações */}
            <section className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
                    <Pill className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#3E2723]">
                      Próximas Medicações ({data.pendingDoses.length})
                    </h2>
                    <p className="text-xs text-[#6D4C41]">
                      Doses pendentes de hoje
                    </p>
                  </div>
                </div>
              </div>

              {data.pendingDoses.length === 0 ? (
                <div className="rounded-xl bg-[#FAF6F0] p-4 text-center text-xs font-medium text-[#6D4C41]">
                  Nenhuma medicação pendente para hoje.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.pendingDoses.map((dose) => (
                    <div
                      key={dose.id}
                      className={`rounded-xl border p-3 ${
                        dose.isOverdue
                          ? "border-2 border-red-500 bg-red-50"
                          : "border-[#E6D9C8] bg-[#FAF6F0]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-[#3E2723]">
                          {dose.dogName}
                        </span>
                        {dose.isOverdue ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                            <AlertTriangle className="h-3 w-3" />
                            ATRASADA (+{dose.overdueMinutes}m)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#7C4A21] border border-[#E6D9C8]">
                            <Clock className="h-3 w-3" />
                            {dose.scheduledTime}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-semibold text-[#5D4037]">
                        {dose.medicationName} • {dose.dosage} ({dose.formLabel})
                      </p>
                      {dose.isOverdue ? (
                        <p className="mt-0.5 text-[11px] font-semibold text-red-700">
                          Prevista para {dose.scheduledTime}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Horários de Refeição */}
            <section className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
                  <Utensils className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#3E2723]">
                    Horários de Refeição
                  </h2>
                  <p className="text-xs text-[#6D4C41]">
                    Rotina da unidade {data.branchName}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {data.mealSchedules.map((meal) => (
                  <div
                    key={meal.key}
                    className="flex items-center justify-between rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#3E2723]">
                        {meal.label}
                      </p>
                      <p className="text-xs text-[#6D4C41]">
                        {meal.enabledCount} cão(ães) •{" "}
                        {meal.pendingCount > 0
                          ? `${meal.pendingCount} pendente(s)`
                          : "Tudo registrado"}
                      </p>
                    </div>
                    <span className="rounded-xl bg-white px-3 py-1.5 font-mono text-sm font-bold text-[#7C4A21] border border-[#E6D9C8]">
                      {meal.time}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
