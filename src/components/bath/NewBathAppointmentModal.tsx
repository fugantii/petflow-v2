"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bath,
  Check,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  BATH_SERVICE_DEFAULT_PRICES,
  BATH_SERVICE_OPTIONS,
  DOG_SIZE_LABELS,
} from "@/lib/constants";
import { getSaoPauloTodayDateString } from "@/lib/date";

export interface NewBathDogOption {
  id: string;
  name: string;
  breed: string;
  size?: string;
  tutorName: string;
  exemptFromServiceFees: boolean;
  isPresentToday?: boolean;
}

interface NewBathAppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  dogs: NewBathDogOption[];
  defaultDate?: string;
  onSuccess?: (result: { message: string; scheduledDate: string }) => void;
}

function getDefaultPriceForService(
  serviceName: string,
  exemptFromServiceFees: boolean
): string {
  if (exemptFromServiceFees) return "0.00";
  const base = BATH_SERVICE_DEFAULT_PRICES[serviceName] ?? 80;
  return base.toFixed(2);
}

export function NewBathAppointmentModal({
  isOpen,
  onClose,
  dogs,
  defaultDate,
  onSuccess,
}: NewBathAppointmentModalProps) {
  const router = useRouter();
  const todaySP = getSaoPauloTodayDateString();

  const sortedDogs = useMemo(() => {
    return [...dogs].sort((a, b) => {
      if (Boolean(a.isPresentToday) !== Boolean(b.isPresentToday)) {
        return a.isPresentToday ? -1 : 1;
      }
      return a.name.localeCompare(b.name, "pt-BR");
    });
  }, [dogs]);

  const [searchQuery, setSearchQuery] = useState("");
  const [dogId, setDogId] = useState("");
  const [serviceName, setServiceName] = useState<string>(
    BATH_SERVICE_OPTIONS[0]
  );
  const [price, setPrice] = useState("80.00");
  const [scheduledDate, setScheduledDate] = useState(defaultDate || todaySP);
  const [scheduledTime, setScheduledTime] = useState("10:00");
  const [notes, setNotes] = useState("");
  const [notifyTutor, setNotifyTutor] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const firstDog = sortedDogs[0] ?? null;
    const initialService = BATH_SERVICE_OPTIONS[0];
    setSearchQuery("");
    setDogId(firstDog?.id ?? "");
    setServiceName(initialService);
    setPrice(
      getDefaultPriceForService(
        initialService,
        Boolean(firstDog?.exemptFromServiceFees)
      )
    );
    setScheduledDate(defaultDate || getSaoPauloTodayDateString());
    setScheduledTime("10:00");
    setNotes("");
    setNotifyTutor(true);
    setErrorMessage(null);
    setDuplicateWarning(null);
  }, [isOpen, defaultDate, sortedDogs]);

  const filteredDogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedDogs;
    return sortedDogs.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.tutorName.toLowerCase().includes(q) ||
        d.breed.toLowerCase().includes(q)
    );
  }, [sortedDogs, searchQuery]);

  const selectedDog = useMemo(
    () => sortedDogs.find((d) => d.id === dogId) ?? null,
    [sortedDogs, dogId]
  );

  if (!isOpen) return null;

  function handleSelectDog(dog: NewBathDogOption) {
    setDogId(dog.id);
    setDuplicateWarning(null);
    setErrorMessage(null);
    setPrice(getDefaultPriceForService(serviceName, dog.exemptFromServiceFees));
  }

  function handleServiceChange(nextService: string) {
    setServiceName(nextService);
    setPrice(
      getDefaultPriceForService(
        nextService,
        Boolean(selectedDog?.exemptFromServiceFees)
      )
    );
  }

  async function submitAppointment(allowDuplicate: boolean) {
    if (!dogId) {
      setErrorMessage("Selecione um cão para agendar o banho.");
      return;
    }

    const numericPrice = selectedDog?.exemptFromServiceFees
      ? 0
      : Number(price.replace(",", "."));
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setErrorMessage("Informe um valor válido (R$ 0,00 ou maior).");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/bath-appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dogId,
          scheduledDate,
          scheduledTime,
          serviceName,
          price: numericPrice,
          notes: notes.trim() || undefined,
          notifyTutor,
          allowDuplicate,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        requiresDuplicateConfirmation?: boolean;
      };

      if (response.status === 409 && body.requiresDuplicateConfirmation) {
        setDuplicateWarning(
          body.error ??
            "Este cão já possui um banho agendado nesta data. Deseja agendar outro mesmo assim?"
        );
        return;
      }

      if (!response.ok) {
        setErrorMessage(body.error ?? "Não foi possível agendar o banho.");
        return;
      }

      const successMsg =
        body.message ?? "Banho agendado e enviado para a Agenda de Banhos!";
      onClose();
      onSuccess?.({ message: successMsg, scheduledDate });
      router.refresh();
    } catch {
      setErrorMessage("Erro de conexão ao agendar banho.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitAppointment(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E8DDD0] bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EFE6DA] pb-3">
          <h3 className="flex items-center gap-2 text-lg font-bold text-[#3E2723]">
            <Bath className="h-5 w-5 text-[#7C4A21]" />
            Agendar Banho
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
            aria-label="Fechar modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
          {/* Seleção pesquisável de cão */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-[#6D4C41]">
              Cão (busque por nome do cão ou tutor) *
            </label>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Digite o nome do cão ou do tutor..."
                className="w-full rounded-xl border border-[#E8DDD0] bg-[#FAF6F0] py-2 pr-3 pl-9 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
              />
            </div>

            <div className="max-h-44 overflow-y-auto rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/50 divide-y divide-[#EFE6DA]">
              {filteredDogs.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-[#6D4C41]">
                  Nenhum cão encontrado para &quot;{searchQuery}&quot;.
                </p>
              ) : (
                filteredDogs.map((d) => {
                  const isSelected = d.id === dogId;
                  const sizeLabel = d.size
                    ? DOG_SIZE_LABELS[d.size] ?? d.size
                    : null;

                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleSelectDog(d)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition ${
                        isSelected
                          ? "bg-[#7C4A21]/10"
                          : "hover:bg-[#FAF6F0]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-[#3E2723]">
                            {d.name}
                          </span>
                          {d.isPresentToday ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                              Presente hoje
                            </span>
                          ) : null}
                          {d.exemptFromServiceFees ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FFF8E6] px-2 py-0.5 text-[10px] font-semibold text-[#8A5A00] border border-[#E6D9C8]">
                              <ShieldCheck className="h-3 w-3" />
                              Isento
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-[#6D4C41]">
                          {d.breed}
                          {sizeLabel ? ` • Porte ${sizeLabel}` : ""} • Tutor:{" "}
                          {d.tutorName}
                        </p>
                      </div>

                      {isSelected ? (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#7C4A21] text-white">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>

            {selectedDog ? (
              <p className="mt-1.5 text-xs font-medium text-[#6D4C41]">
                Selecionado:{" "}
                <strong className="text-[#3E2723]">{selectedDog.name}</strong>{" "}
                (Tutor: {selectedDog.tutorName})
              </p>
            ) : null}
          </div>

          {/* Serviço & Valor */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Serviço de Banho *
              </label>
              <select
                required
                value={serviceName}
                onChange={(e) => handleServiceChange(e.target.value)}
                className="w-full rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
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
                className="w-full rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21] disabled:opacity-60"
              />
              <p className="mt-1 text-[11px] text-[#8D6E63]">
                {selectedDog?.exemptFromServiceFees
                  ? "Tutor isento de taxas (R$ 0,00)."
                  : "Editável conforme porte/pelagem ou R$ 0,00 para cortesia."}
              </p>
            </div>
          </div>

          {/* Data & Horário */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Data do Banho *
              </label>
              <input
                type="date"
                required
                value={scheduledDate}
                onChange={(e) => {
                  setScheduledDate(e.target.value);
                  setDuplicateWarning(null);
                }}
                className="w-full rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Horário previsto *
              </label>
              <input
                type="time"
                required
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
              />
            </div>
          </div>

          {/* Observações */}
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
              Observações / Cuidados (opcional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Shampoo hipoalergênico na mochila, Tutor busca às 17h30..."
              className="w-full rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
            />
          </div>

          {/* Checkbox Notificar Tutor */}
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 px-3.5 py-2.5 text-xs font-semibold text-[#3E2723]">
            <input
              type="checkbox"
              checked={notifyTutor}
              onChange={(e) => setNotifyTutor(e.target.checked)}
              className="h-4 w-4 rounded accent-[#7C4A21]"
            />
            Notificar tutor no portal (envia mensagem automática)
          </label>

          {errorMessage ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900">
              {errorMessage}
            </div>
          ) : null}

          {duplicateWarning ? (
            <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{duplicateWarning}</span>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDuplicateWarning(null)}
                  className="cursor-pointer rounded-lg border border-[#E8DDD0] bg-white px-3 py-1.5 font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void submitAppointment(true)}
                  className="cursor-pointer rounded-lg bg-[#7C4A21] px-3 py-1.5 font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isSubmitting ? "Agendando..." : "Agendar mesmo assim"}
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[#E8DDD0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || dogs.length === 0}
              className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
            >
              {isSubmitting ? "Agendando..." : "Confirmar Agendamento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
