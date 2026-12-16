"use client";

import { useMemo, useState } from "react";
import {
  BedDouble,
  Calendar,
  Dog as DogIcon,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  formatShortDateBR,
  getSaoPauloTodayDateString,
  toSaoPauloDateString,
} from "@/lib/date";
import { calculateHotelStayBilling } from "@/lib/hotel-pricing";

export interface HotelTutorOption {
  id: string;
  name: string;
  phone: string;
  exemptFromServiceFees: boolean;
  dogs: { id: string; name: string; breed: string }[];
}

export interface HotelOccupancyRange {
  dogId: string;
  checkInDate: string;
  checkOutDate: string;
}

interface NewHotelReservationModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
  tutorOptions: HotelTutorOption[];
  activeHotelRanges: HotelOccupancyRange[];
  defaultHotelDailyRate: number;
  hotelExtraHourRate?: number;
  hotelExtraHourToleranceMinutes?: number;
  maxHotelCapacity: number;
}

function formatCurrencyBR(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function addDaysToDateString(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function NewHotelReservationModal({
  open,
  onClose,
  onSuccess,
  tutorOptions,
  activeHotelRanges,
  defaultHotelDailyRate,
  hotelExtraHourRate = 25,
  hotelExtraHourToleranceMinutes = 15,
  maxHotelCapacity,
}: NewHotelReservationModalProps) {
  const todaySP = getSaoPauloTodayDateString();
  const [tutorSearch, setTutorSearch] = useState("");
  const [selectedTutorId, setSelectedTutorId] = useState(
    tutorOptions[0]?.id ?? ""
  );
  const [selectedDogIds, setSelectedDogIds] = useState<string[]>(() =>
    tutorOptions[0]?.dogs[0] ? [tutorOptions[0].dogs[0].id] : []
  );
  const [checkInDate, setCheckInDate] = useState(todaySP);
  const [checkOutDate, setCheckOutDate] = useState(() =>
    addDaysToDateString(todaySP, 1)
  );
  const [expectedCheckInTime, setExpectedCheckInTime] = useState("09:00");
  const [expectedCheckOutTime, setExpectedCheckOutTime] = useState("09:00");
  const [checkOutTimeManuallyEdited, setCheckOutTimeManuallyEdited] =
    useState(false);
  const [dailyRateInput, setDailyRateInput] = useState(() =>
    tutorOptions[0]?.exemptFromServiceFees
      ? "0.00"
      : defaultHotelDailyRate.toFixed(2)
  );
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredTutors = useMemo(() => {
    const q = tutorSearch.trim().toLowerCase();
    if (!q) return tutorOptions;
    return tutorOptions.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q) ||
        t.dogs.some((d) => d.name.toLowerCase().includes(q))
    );
  }, [tutorOptions, tutorSearch]);

  const selectedTutor = useMemo(
    () => tutorOptions.find((t) => t.id === selectedTutorId) ?? null,
    [tutorOptions, selectedTutorId]
  );

  function handleSelectTutor(tutorId: string) {
    setSelectedTutorId(tutorId);
    const tutor = tutorOptions.find((t) => t.id === tutorId);
    if (tutor) {
      setSelectedDogIds(tutor.dogs.length === 1 ? [tutor.dogs[0].id] : []);
      setDailyRateInput(
        tutor.exemptFromServiceFees ? "0.00" : defaultHotelDailyRate.toFixed(2)
      );
    } else {
      setSelectedDogIds([]);
    }
    setError(null);
  }

  function toggleDog(dogId: string) {
    setSelectedDogIds((prev) =>
      prev.includes(dogId)
        ? prev.filter((id) => id !== dogId)
        : [...prev, dogId]
    );
  }

  const effectiveRate = selectedTutor?.exemptFromServiceFees
    ? 0
    : Math.max(0, Number(dailyRateInput) || 0);
  const effectiveExtraHourRate = selectedTutor?.exemptFromServiceFees
    ? 0
    : hotelExtraHourRate;

  const billingPreview = useMemo(() => {
    if (!checkInDate || !checkOutDate) return null;
    return calculateHotelStayBilling({
      checkInDate,
      checkInTime: expectedCheckInTime,
      checkOutDate,
      checkOutTime: expectedCheckOutTime,
      dailyRate: effectiveRate,
      extraHourRate: effectiveExtraHourRate,
      toleranceMinutes: hotelExtraHourToleranceMinutes,
    });
  }, [
    checkInDate,
    expectedCheckInTime,
    checkOutDate,
    expectedCheckOutTime,
    effectiveRate,
    effectiveExtraHourRate,
    hotelExtraHourToleranceMinutes,
  ]);

  const occupancyInPeriod = useMemo(() => {
    if (!checkInDate || !checkOutDate || checkOutDate < checkInDate) return 0;
    const occupiedDogs = new Set<string>();
    for (const r of activeHotelRanges) {
      const rStart = toSaoPauloDateString(r.checkInDate);
      const rEnd = toSaoPauloDateString(r.checkOutDate);
      if (rStart <= checkOutDate && rEnd >= checkInDate) {
        occupiedDogs.add(r.dogId);
      }
    }
    return occupiedDogs.size;
  }, [activeHotelRanges, checkInDate, checkOutDate]);

  const dogCount = Math.max(1, selectedDogIds.length);
  const perDogTotal = billingPreview && billingPreview.ok ? billingPreview.grandTotal : 0;
  const estimatedTotal = perDogTotal * dogCount;
  const projectedOccupancy = occupancyInPeriod + selectedDogIds.length;
  const overCapacity = projectedOccupancy > maxHotelCapacity;

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTutorId) {
      setError("Selecione um tutor.");
      return;
    }
    if (selectedDogIds.length === 0) {
      setError("Selecione pelo menos um cão para a reserva.");
      return;
    }
    if (!checkInDate || !checkOutDate || checkOutDate < checkInDate) {
      setError("A data de check-out deve ser igual ou posterior ao check-in.");
      return;
    }

    if (!billingPreview || !billingPreview.ok) {
      setError(
        billingPreview && !billingPreview.ok
          ? billingPreview.error
          : "Informe datas e horários válidos."
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/hotel-reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tutorId: selectedTutorId,
          dogIds: selectedDogIds,
          checkInDate,
          checkOutDate,
          expectedCheckInTime,
          expectedCheckOutTime,
          dailyRate: effectiveRate,
          notes: notes.trim() || undefined,
        }),
      });

      const body = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };

      if (!res.ok || !body.ok) {
        setError(body.error ?? "Não foi possível criar a reserva de hotel.");
        return;
      }

      setNotes("");
      onSuccess(
        body.message ??
          "Reserva confirmada e Contrato de Hospedagem gerado para assinatura!"
      );
    } catch {
      setError("Erro de conexão ao salvar reserva de hotel.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DFD2C0] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#EFE6DA] bg-[#FAF6F0] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7C4A21] text-white">
              <BedDouble className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#3E2723]">
                Nova Reserva de Hotel
              </h3>
              <p className="text-xs text-[#6D4C41]">
                Confirmação direta na agenda com contrato automático
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#EFE6DA]"
            aria-label="Fechar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900">
              {error}
            </div>
          ) : null}

          {/* Seletor pesquisável de Tutor */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
              1. Tutor Responsável
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
              <input
                type="text"
                value={tutorSearch}
                onChange={(e) => setTutorSearch(e.target.value)}
                placeholder="Buscar tutor por nome, telefone ou nome do cão..."
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 py-2 pl-9 pr-3 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:outline-none"
              />
            </div>

            <select
              value={selectedTutorId}
              onChange={(e) => handleSelectTutor(e.target.value)}
              className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2.5 text-sm font-medium text-[#3E2723] focus:border-[#7C4A21] focus:outline-none"
            >
              {filteredTutors.length === 0 ? (
                <option value="">Nenhum tutor encontrado</option>
              ) : (
                filteredTutors.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.phone}) — {t.dogs.map((d) => d.name).join(", ")}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Checkboxes dos Cães */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
              2. Cães para Hospedagem ({selectedDogIds.length} selecionado
              {selectedDogIds.length === 1 ? "" : "s"})
            </label>

            {!selectedTutor || selectedTutor.dogs.length === 0 ? (
              <p className="rounded-xl bg-[#FAF6F0] px-3 py-3 text-xs text-[#6D4C41]">
                Este tutor não possui cães ativos vinculados nesta filial.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {selectedTutor.dogs.map((dog) => {
                  const checked = selectedDogIds.includes(dog.id);
                  return (
                    <label
                      key={dog.id}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${
                        checked
                          ? "border-[#7C4A21] bg-[#FAF6F0]"
                          : "border-[#DFD2C0] bg-white hover:bg-[#FAF6F0]/50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDog(dog.id)}
                        className="h-4 w-4 accent-[#7C4A21]"
                      />
                      <DogIcon className="h-4 w-4 text-[#7C4A21]" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#3E2723]">
                          {dog.name}
                        </p>
                        <p className="truncate text-[11px] text-[#6D4C41]">
                          {dog.breed}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Datas e Horários Previstos */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/50 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
                Entrada Prevista (Check-in)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#6D4C41]">
                    Data
                  </label>
                  <input
                    type="date"
                    value={checkInDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCheckInDate(val);
                      if (checkOutDate < val) {
                        setCheckOutDate(val);
                      }
                    }}
                    required
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#6D4C41]">
                    Horário
                  </label>
                  <input
                    type="time"
                    value={expectedCheckInTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setExpectedCheckInTime(val);
                      if (!checkOutTimeManuallyEdited) {
                        setExpectedCheckOutTime(val);
                      }
                    }}
                    required
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/50 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
                Saída Prevista (Check-out)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#6D4C41]">
                    Data
                  </label>
                  <input
                    type="date"
                    min={checkInDate}
                    value={checkOutDate}
                    onChange={(e) => setCheckOutDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#6D4C41]">
                    Horário
                  </label>
                  <input
                    type="time"
                    value={expectedCheckOutTime}
                    onChange={(e) => {
                      setCheckOutTimeManuallyEdited(true);
                      setExpectedCheckOutTime(e.target.value);
                    }}
                    required
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Simulação Ao Vivo & Lotação */}
          {billingPreview && billingPreview.ok ? (
            <div className="space-y-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] p-4 text-xs text-[#3E2723]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#7C4A21]">
                  <Calendar className="h-4 w-4" />
                  {formatShortDateBR(checkInDate)} às {expectedCheckInTime} →{" "}
                  {formatShortDateBR(checkOutDate)} às {expectedCheckOutTime} (
                  {billingPreview.formattedDuration})
                </span>
                <span
                  className={`font-semibold ${
                    overCapacity ? "text-amber-800" : "text-[#6D4C41]"
                  }`}
                >
                  Lotação prevista: {projectedOccupancy} / {maxHotelCapacity}{" "}
                  vagas{overCapacity ? " (acima da capacidade!)" : ""}
                </span>
              </div>

              <p className="text-sm font-semibold text-[#3E2723]">
                {billingPreview.days} diária
                {billingPreview.days === 1 ? "" : "s"} (
                {formatCurrencyBR(billingPreview.daysTotal)})
                {billingPreview.extraHours > 0
                  ? ` + ${billingPreview.extraHours}h adiciona${
                      billingPreview.extraHours === 1 ? "l" : "is"
                    } (${formatCurrencyBR(billingPreview.extraHoursTotal)})`
                  : ""}{" "}
                ={" "}
                <span className="text-[#7C4A21]">
                  {formatCurrencyBR(billingPreview.grandTotal)}
                </span>
                {dogCount > 1 ? ` por cão • Total (${dogCount} cães): ${formatCurrencyBR(estimatedTotal)}` : ""}
              </p>

              {billingPreview.dailyCapApplied ? (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                  Teto de diária aplicado (mais econômico que cobrar horas
                  avulsas).
                </p>
              ) : null}
            </div>
          ) : billingPreview && !billingPreview.ok ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800">
              {billingPreview.error}
            </div>
          ) : null}

          {/* Valor da Diária & Total */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
                <span>Valor da Diária 24h (R$)</span>
                {selectedTutor?.exemptFromServiceFees ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E6] px-2 py-0.5 text-[10px] font-semibold text-[#8A5A00]">
                    <ShieldCheck className="h-3 w-3" />
                    Isento
                  </span>
                ) : null}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={Boolean(selectedTutor?.exemptFromServiceFees)}
                value={
                  selectedTutor?.exemptFromServiceFees
                    ? "0.00"
                    : dailyRateInput
                }
                onChange={(e) => setDailyRateInput(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm font-semibold text-[#3E2723] disabled:opacity-60"
              />
              <p className="mt-1 text-[11px] text-[#6D4C41]">
                Hora extra da unidade: {formatCurrencyBR(effectiveExtraHourRate)}/h (tolerância {hotelExtraHourToleranceMinutes} min)
              </p>
            </div>

            <div className="flex flex-col justify-end rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] px-4 py-2.5">
              <span className="text-[11px] font-semibold uppercase text-[#6D4C41]">
                Total Estimado ({dogCount} cão{dogCount === 1 ? "" : "s"} •{" "}
                {billingPreview && billingPreview.ok
                  ? billingPreview.summaryLabel
                  : "—"}
                )
              </span>
              <span className="text-lg font-bold text-[#7C4A21]">
                {formatCurrencyBR(estimatedTotal)}
              </span>
            </div>
          </div>

          {/* Observações */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
              Observações da Hospedagem
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Trazer ração pesada, check-in às 9h, medicação noturna..."
              className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:outline-none"
            />
          </div>

          <p className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/80 px-3.5 py-2.5 text-[11px] text-[#6D4C41]">
            Ao salvar, a reserva será confirmada na agenda e o Contrato de
            Hospedagem será gerado automaticamente para assinatura no Portal do
            Tutor.
          </p>

          <div className="flex items-center justify-end gap-2 border-t border-[#EFE6DA] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#6D4C41] hover:bg-[#FAF6F0] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || selectedDogIds.length === 0}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#653B19] disabled:opacity-50"
            >
              <BedDouble className="h-4 w-4" />
              {submitting
                ? "Confirmando e Gerando Contrato..."
                : "Confirmar Reserva e Gerar Contrato"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
