"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bath,
  CheckCircle2,
  Clock,
  Dog as DogIcon,
  Inbox,
  Megaphone,
  Play,
  Plus,
  ShieldCheck,
  Tv,
  X,
  XCircle,
} from "lucide-react";
import type { BathStatus } from "@prisma/client";
import {
  callBathToTvAction,
  cancelBathAction,
  completeBathAction,
  createBathAppointmentAction,
  startBathAction,
} from "@/app/actions/bath-actions";
import { BATH_SERVICE_OPTIONS, BATH_STATUS_LABELS } from "@/lib/constants";
import { formatDateBR, formatTimeSP } from "@/lib/date";

export interface BathDogOption {
  id: string;
  name: string;
  breed: string;
  tutorName: string;
  exemptFromServiceFees: boolean;
}

export interface BathAppointmentItem {
  id: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  dogPhotoUrl: string | null;
  tutorName: string;
  exemptFromServiceFees: boolean;
  scheduledDate: string;
  scheduledTime: string;
  serviceType: string;
  coatDetails: string | null;
  price: number;
  status: BathStatus;
  calledToTvAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

interface BathsClientProps {
  selectedDate: string;
  dogs: BathDogOption[];
  appointments: BathAppointmentItem[];
  pendingRequestsCount: number;
  canManageOrders: boolean;
}

const STATUS_BADGE_CLASS: Record<BathStatus, string> = {
  REQUESTED: "bg-sky-100 text-sky-900 border-sky-200",
  SCHEDULED: "bg-[#FAF6F0] text-[#7C4A21] border-[#E6D9C8]",
  CALLED_TO_TV: "bg-amber-500 text-white border-amber-600 animate-pulse",
  IN_PROGRESS: "bg-emerald-600 text-white border-emerald-700",
  DONE: "bg-emerald-100 text-emerald-900 border-emerald-200",
  CANCELED: "bg-stone-100 text-stone-600 border-stone-200",
};

function formatCurrencyBR(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function BathsClient({
  selectedDate,
  dogs,
  appointments,
  pendingRequestsCount,
  canManageOrders,
}: BathsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [dogId, setDogId] = useState(dogs[0]?.id ?? "");
  const [scheduledDate, setScheduledDate] = useState(selectedDate);
  const [scheduledTime, setScheduledTime] = useState("10:00");
  const [serviceType, setServiceType] = useState<string>(BATH_SERVICE_OPTIONS[0]);
  const [coatDetails, setCoatDetails] = useState("");
  const [price, setPrice] = useState("80.00");

  const selectedDog = useMemo(
    () => dogs.find((d) => d.id === dogId) ?? null,
    [dogs, dogId]
  );

  const activeCount = useMemo(
    () =>
      appointments.filter((a) =>
        ["SCHEDULED", "CALLED_TO_TV", "IN_PROGRESS"].includes(a.status)
      ).length,
    [appointments]
  );

  function openNewModal() {
    const firstDog = dogs[0] ?? null;
    setDogId(firstDog?.id ?? "");
    setScheduledDate(selectedDate);
    setScheduledTime("10:00");
    setServiceType(BATH_SERVICE_OPTIONS[0]);
    setCoatDetails("");
    setPrice(firstDog?.exemptFromServiceFees ? "0.00" : "80.00");
    setIsModalOpen(true);
  }

  function handleDogChange(nextDogId: string) {
    setDogId(nextDogId);
    const dog = dogs.find((d) => d.id === nextDogId);
    if (dog?.exemptFromServiceFees) {
      setPrice("0.00");
    } else if (price === "0.00") {
      setPrice("80.00");
    }
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createBathAppointmentAction({
        dogId,
        scheduledDate,
        scheduledTime,
        serviceType,
        coatDetails,
        price: selectedDog?.exemptFromServiceFees ? 0 : Number(price),
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setIsModalOpen(false);
        if (scheduledDate !== selectedDate) {
          router.push(`/dashboard/banhos?date=${scheduledDate}`);
        } else {
          router.refresh();
        }
      }
    });
  }

  function runAction(fn: () => Promise<{ ok: boolean; message: string }>) {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#3E2723]">
            Agenda de Banhos
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Integração direta com o Modo TV do Pátio • {formatDateBR(selectedDate)} ({activeCount} em fila/andamento)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                router.push(`/dashboard/banhos?date=${e.target.value}`);
              }
            }}
            className="rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
          />

          <Link
            href="/dashboard/tv"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0] sm:text-sm"
          >
            <Tv className="h-4 w-4 text-[#7C4A21]" />
            Abrir Modo TV
          </Link>

          <button
            type="button"
            onClick={openNewModal}
            disabled={dogs.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#653B19] disabled:opacity-50 sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            + Agendar Banho
          </button>
        </div>
      </div>

      {canManageOrders && pendingRequestsCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950">
          <span className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-amber-700" />
            Existem {pendingRequestsCount} solicitação(ões) de banho aguardando aprovação na Central de Pedidos.
          </span>
          <Link
            href="/dashboard/pedidos?tab=banhos"
            className="rounded-xl bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
          >
            Ver Solicitações
          </Link>
        </div>
      ) : null}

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

      {appointments.length === 0 ? (
        <div className="rounded-2xl border border-[#E6D9C8] bg-white p-10 text-center">
          <Bath className="mx-auto h-10 w-10 text-[#8D6E63]" />
          <p className="mt-3 text-base font-semibold text-[#3E2723]">
            Nenhum banho agendado para {formatDateBR(selectedDate)}
          </p>
          <p className="mt-1 text-xs text-[#6D4C41]">
            Clique em &quot;+ Agendar Banho&quot; para incluir um atendimento na fila do dia.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {appointments.map((item) => {
            const canCancel =
              item.status === "SCHEDULED" ||
              item.status === "CALLED_TO_TV" ||
              item.status === "IN_PROGRESS";

            return (
              <div
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 shadow-xs transition ${
                  item.status === "CALLED_TO_TV"
                    ? "border-2 border-amber-500 bg-amber-50/90"
                    : item.status === "IN_PROGRESS"
                      ? "border-2 border-emerald-400 bg-emerald-50/75"
                      : "border-[#E6D9C8] bg-white"
                }`}
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  {item.dogPhotoUrl ? (
                    <Image
                      src={item.dogPhotoUrl}
                      alt={item.dogName}
                      width={52}
                      height={52}
                      unoptimized
                      className="h-13 w-13 shrink-0 rounded-full border border-[#E6D9C8] object-cover"
                    />
                  ) : (
                    <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full border border-[#E6D9C8] bg-[#FAF6F0] text-[#7C4A21]">
                      <DogIcon className="h-6 w-6" />
                    </div>
                  )}

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#3E2723] px-2 py-0.5 font-mono text-xs font-bold text-white">
                        {item.scheduledTime}
                      </span>
                      <h3 className="text-base font-bold text-[#3E2723]">
                        {item.dogName}
                      </h3>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE_CLASS[item.status]}`}
                      >
                        {item.status === "CALLED_TO_TV"
                          ? "Chamado na TV do Pátio"
                          : BATH_STATUS_LABELS[item.status] ?? item.status}
                      </span>
                      {item.exemptFromServiceFees ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5A00] border border-[#E6D9C8]">
                          <ShieldCheck className="h-3 w-3" />
                          Isento (Sócio/Equipe — R$ 0,00)
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs font-medium text-[#6D4C41]">
                      {item.dogBreed} • Tutor: {item.tutorName} •{" "}
                      <strong>{item.serviceType}</strong> •{" "}
                      {item.exemptFromServiceFees
                        ? "R$ 0,00 (Isento)"
                        : formatCurrencyBR(item.price)}
                    </p>

                    {item.coatDetails ? (
                      <p className="text-xs text-[#5D4037]">
                        Pelagem/Obs: {item.coatDetails}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap gap-3 text-[11px] text-[#8D6E63]">
                      {item.calledToTvAt ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Chamado TV: {formatTimeSP(item.calledToTvAt)}
                        </span>
                      ) : null}
                      {item.startedAt ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Iniciado: {formatTimeSP(item.startedAt)}
                        </span>
                      ) : null}
                      {item.completedAt ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                          <CheckCircle2 className="h-3 w-3" />
                          Concluído: {formatTimeSP(item.completedAt)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Botões Operacionais de 1 Toque */}
                <div className="flex flex-wrap items-center gap-2">
                  {item.status === "SCHEDULED" ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => runAction(() => callBathToTvAction(item.id))}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#653B19] disabled:opacity-50"
                    >
                      <Megaphone className="h-4 w-4" />
                      Chamar Cão (TV Pátio)
                    </button>
                  ) : null}

                  {item.status === "CALLED_TO_TV" ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => runAction(() => startBathAction(item.id))}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Play className="h-4 w-4" />
                      Iniciar Banho (OK)
                    </button>
                  ) : null}

                  {item.status === "IN_PROGRESS" ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => runAction(() => completeBathAction(item.id))}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Concluir Banho
                    </button>
                  ) : null}

                  {canCancel ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => runAction(() => cancelBathAction(item.id))}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-semibold text-[#8E2A20] hover:bg-[#FDF3F2] disabled:opacity-50"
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

      {/* Modal Agendar Banho */}
      {isModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#3E2723]">
                <Bath className="h-5 w-5 text-[#7C4A21]" />
                Agendar Banho
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Cão *
                </label>
                <select
                  required
                  value={dogId}
                  onChange={(e) => handleDogChange(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                >
                  {dogs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.breed}) — Tutor: {d.tutorName}
                    </option>
                  ))}
                </select>
                {selectedDog?.exemptFromServiceFees ? (
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#E6D9C8] bg-[#FFF8E6] px-2.5 py-1 text-xs font-semibold text-[#8A5A00]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Isento (Sócio/Equipe — R$ 0,00)
                  </div>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Horário *
                  </label>
                  <input
                    type="time"
                    required
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Serviço *
                  </label>
                  <select
                    required
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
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
                    Valor (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    disabled={Boolean(selectedDog?.exemptFromServiceFees)}
                    value={selectedDog?.exemptFromServiceFees ? "0.00" : price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Detalhes da Pelagem / Observações
                </label>
                <textarea
                  rows={2}
                  value={coatDetails}
                  onChange={(e) => setCoatDetails(e.target.value)}
                  placeholder="Ex.: nós atrás das orelhas, shampoo hipoalergênico, secar com difusor..."
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Confirmar Agendamento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
