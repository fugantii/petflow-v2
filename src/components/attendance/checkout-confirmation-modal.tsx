"use client";

import { useEffect, useState, useTransition } from "react";
import {
  AlertCircle,
  BedDouble,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileText,
  Luggage,
  Phone,
  Pill,
  ShieldCheck,
  Sun,
  UserCheck,
  X,
} from "lucide-react";
import { performCheckoutAction } from "@/app/actions/attendance-actions";
import type { CheckinSheetData } from "@/lib/checkin-sheet";
import {
  ATTENDANCE_MODALITY_LABELS,
  MEDICATION_FORM_LABELS,
} from "@/lib/constants";
import { formatShortDateBR, formatTimeSP } from "@/lib/date";
import type { HotelStayBillingResult } from "@/lib/hotel-pricing";
import type { LateFeeEvaluation } from "@/lib/late-fee";
import { formatCurrencyBRL } from "@/lib/pricing";

interface CheckoutSheetResponse extends CheckinSheetData {
  lateFeePreview?: LateFeeEvaluation | null;
  hotelBillingPreview?: HotelStayBillingResult | null;
  canWaiveLateFee?: boolean;
}

interface CheckoutConfirmationModalProps {
  attendanceId: string | null;
  onClose: () => void;
  onCompleted: (message: string) => void;
}

export function CheckoutConfirmationModal({
  attendanceId,
  onClose,
  onCompleted,
}: CheckoutConfirmationModalProps) {
  const [data, setData] = useState<CheckoutSheetResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [checkedBelongings, setCheckedBelongings] = useState<
    Record<string, boolean>
  >({});
  const [agreeConfirmed, setAgreeConfirmed] = useState(false);
  const [waiveLateFee, setWaiveLateFee] = useState(false);
  const [waiveHotelExtraHours, setWaiveHotelExtraHours] = useState(false);
  const [adaptationReport, setAdaptationReport] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!attendanceId) {
      setData(null);
      setLoadError(null);
      setSubmitError(null);
      setCheckedBelongings({});
      setAgreeConfirmed(false);
      setWaiveLateFee(false);
      setWaiveHotelExtraHours(false);
      setAdaptationReport("");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setSubmitError(null);
    setAgreeConfirmed(false);
    setWaiveLateFee(false);
    setWaiveHotelExtraHours(false);
    setAdaptationReport("");

    fetch(`/api/attendance/${attendanceId}/checkin-sheet`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) {
          throw new Error(
            body?.error || "Não foi possível carregar dados para check-out."
          );
        }
        return body as CheckoutSheetResponse;
      })
      .then((sheet) => {
        if (!cancelled) {
          setData(sheet);
          const initialChecked: Record<string, boolean> = {};
          for (const item of sheet.attendance.belongings) {
            initialChecked[item] = false;
          }
          setCheckedBelongings(initialChecked);
          setAdaptationReport(sheet.attendance.adaptationReport ?? "");
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Erro ao carregar conferência de check-out."
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [attendanceId]);

  if (!attendanceId) return null;

  const isAdaptation = data?.attendance.modality === "ADAPTATION";
  const canConfirm =
    Boolean(data) &&
    agreeConfirmed &&
    (!isAdaptation || adaptationReport.trim().length >= 5) &&
    !isPending;

  function markAllBelongingsChecked() {
    if (!data) return;
    const next: Record<string, boolean> = {};
    for (const item of data.attendance.belongings) {
      next[item] = true;
    }
    setCheckedBelongings(next);
  }

  function handleConfirm() {
    if (!attendanceId || !agreeConfirmed) return;
    setSubmitError(null);

    startTransition(async () => {
      const res = await performCheckoutAction({
        attendanceId,
        agreeConfirmed: true,
        adaptationReport: isAdaptation ? adaptationReport : undefined,
        waiveLateFee,
        waiveHotelExtraHours,
      });

      if (!res.ok) {
        setSubmitError(res.message);
        return;
      }

      onCompleted(res.message);
    });
  }

  const hasAnyItem =
    (data?.attendance.belongings.length ?? 0) > 0 ||
    (data?.medications.length ?? 0) > 0 ||
    Boolean(data?.attendance.belongingsNotes);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3E2723]/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6D9C8] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="h-5 w-5 text-[#7C4A21]" />
            <div>
              <h3 className="text-base font-semibold text-[#3E2723]">
                Conferência de Saída & Check-out
              </h3>
              <p className="text-xs text-[#6D4C41]">
                Confira portaria, devolução de pertences/medicamentos e dê o de acordo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white p-2 text-[#3E2723] hover:bg-[#FAF6F0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loading ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-8 text-center text-sm text-[#6D4C41]">
              Carregando ficha de conferência...
            </div>
          ) : loadError ? (
            <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-[#FDF3F2] p-4 text-sm text-[#8E2A20]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          ) : data ? (
            <>
              {/* Bloco 1 — Conferência de Portaria */}
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                    <UserCheck className="h-3.5 w-3.5" />
                    Bloco 1 — Conferência de Portaria ({data.dog.name})
                  </h4>
                  {data.attendance.modality === "HOTEL" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                      <BedDouble className="h-3 w-3" />
                      HOTEL
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <Sun className="h-3 w-3" />
                      {ATTENDANCE_MODALITY_LABELS[data.attendance.modality] ??
                        data.attendance.modality}
                    </span>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#FAF6F0] p-3">
                    <p className="text-[11px] font-semibold uppercase text-[#6D4C41]">
                      Tutor Responsável
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[#3E2723]">
                      {data.tutors[0]?.name ||
                        data.attendance.emergencyName ||
                        "Não informado"}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-[#6D4C41]">
                      <Phone className="h-3 w-3" />
                      {data.tutors[0]?.phone ||
                        data.attendance.emergencyPhone ||
                        "Sem telefone"}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#FAF6F0] p-3">
                    <p className="text-[11px] font-semibold uppercase text-[#6D4C41]">
                      Pessoas Autorizadas a Retirar
                    </p>
                    {data.tutors.some((t) => t.authorizedPickups) ? (
                      <div className="mt-0.5 space-y-1 text-xs font-medium text-[#3E2723]">
                        {data.tutors
                          .filter((t) => t.authorizedPickups)
                          .map((t) => (
                            <p key={t.id}>{t.authorizedPickups}</p>
                          ))}
                      </div>
                    ) : (
                      <p className="mt-0.5 text-xs text-[#8D6E63]">
                        Apenas tutor(es) cadastrado(s).
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Bloco 2 — Conferência da Ficha de Check-in */}
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                    <Luggage className="h-3.5 w-3.5" />
                    Bloco 2 — Conferência da Ficha de Check-in
                  </h4>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6D4C41]">
                    <Clock className="h-3.5 w-3.5 text-[#7C4A21]" />
                    Entrada às {formatTimeSP(data.attendance.checkInAt)}
                  </span>
                </div>

                {data.attendance.tutorInstructions ? (
                  <div className="rounded-xl bg-[#FAF6F0] px-3 py-2 text-xs text-[#3E2723]">
                    <span className="font-semibold">Recomendações registradas:</span>{" "}
                    {data.attendance.tutorInstructions}
                  </div>
                ) : null}

                {!hasAnyItem ? (
                  <p className="rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] p-3 text-xs font-medium text-[#6D4C41]">
                    Nenhum pertence ou medicamento registrado na ficha de check-in.
                  </p>
                ) : (
                  <>
                    {data.attendance.belongings.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#3E2723]">
                            Checklist de Pertences Entregues na Entrada:
                          </span>
                          <button
                            type="button"
                            onClick={markAllBelongingsChecked}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#FAF6F0] px-2.5 py-1 text-xs font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            Marcar todos como conferidos
                          </button>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          {data.attendance.belongings.map((item) => {
                            const checked = Boolean(checkedBelongings[item]);
                            return (
                              <label
                                key={item}
                                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                                  checked
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                    : "border-[#DFD2C0] bg-[#FAF6F0] text-[#3E2723]"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setCheckedBelongings((prev) => ({
                                      ...prev,
                                      [item]: e.target.checked,
                                    }))
                                  }
                                  className="h-4 w-4 accent-[#7C4A21]"
                                />
                                <span>{item}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {data.attendance.belongingsNotes ? (
                      <p className="text-xs text-[#6D4C41]">
                        <strong className="text-[#3E2723]">Observações:</strong>{" "}
                        {data.attendance.belongingsNotes}
                      </p>
                    ) : null}

                    {data.medications.length > 0 ? (
                      <div className="space-y-2 border-t border-[#EFE6DA] pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#3E2723]">
                            <Pill className="h-3.5 w-3.5 text-[#7C4A21]" />
                            Devolver Frascos / Cartelas de Medicação:
                          </span>
                          {data.attendance.prescriptionAttachmentUrl ? (
                            <a
                              href={data.attendance.prescriptionAttachmentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C4A21] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Ver anexo da receita
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>

                        <div className="space-y-1.5">
                          {data.medications.map((med) => {
                            const appliedCount = med.doseLogs.filter(
                              (l) => l.administeredAt
                            ).length;
                            return (
                              <div
                                key={med.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs"
                              >
                                <div>
                                  <span className="font-semibold text-[#3E2723]">
                                    Remédio {med.slotIndex}: {med.medicationName}
                                  </span>{" "}
                                  <span className="text-[#6D4C41]">
                                    ({MEDICATION_FORM_LABELS[med.formType] ?? med.formType} •{" "}
                                    {med.dosage})
                                  </span>
                                </div>
                                <span className="font-semibold text-amber-800">
                                  {appliedCount} de {med.doseLogs.length} doses aplicadas
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
              </div>

              {/* Bloco 3 — Relatório Comportamental (apenas ADAPTATION) */}
              {isAdaptation ? (
                <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                    Bloco 3 — Relatório Comportamental da Adaptação *
                  </h4>
                  <textarea
                    rows={3}
                    value={adaptationReport}
                    onChange={(e) => setAdaptationReport(e.target.value)}
                    placeholder="Descreva como o cão interagiu com o grupo, equipe, alimentação e descanso durante o dia de adaptação..."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21] focus:bg-white"
                  />
                  <p className="text-[11px] text-[#6D4C41]">
                    Obrigatório para concluir saída de cães em Adaptação.
                  </p>
                </div>
              ) : null}

              {/* Bloco de Apuração Real de Hotel (24h + Hora Adicional) */}
              {data.attendance.modality === "HOTEL" &&
              data.hotelBillingPreview &&
              data.hotelBillingPreview.ok ? (
                <div className="space-y-2 rounded-2xl border-2 border-[#DFD2C0] bg-white p-4 text-xs text-[#3E2723]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#7C4A21]">
                      <BedDouble className="h-4 w-4" />
                      Apuração Real da Hospedagem (24h)
                    </span>
                    <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 font-bold text-[#7C4A21] border border-[#E6D9C8]">
                      {data.hotelBillingPreview.summaryLabel}
                    </span>
                  </div>

                  <p className="text-[#5D4037]">
                    Entrada real:{" "}
                    <strong>
                      {data.attendance.checkInAt
                        ? `${formatShortDateBR(data.attendance.checkInAt)} ${formatTimeSP(data.attendance.checkInAt)}`
                        : "--/-- --:--"}
                    </strong>{" "}
                    • Permanência:{" "}
                    <strong>{data.hotelBillingPreview.formattedDuration}</strong>{" "}
                    →{" "}
                    <strong>
                      {data.hotelBillingPreview.days} diária
                      {data.hotelBillingPreview.days === 1 ? "" : "s"}
                    </strong>
                    {data.hotelBillingPreview.extraHours > 0
                      ? ` (+ ${data.hotelBillingPreview.extraHours} hora${
                          data.hotelBillingPreview.extraHours === 1 ? "" : "s"
                        } adicional${
                          data.hotelBillingPreview.extraHours === 1 ? "" : "is"
                        } = ${
                          waiveHotelExtraHours
                            ? "R$ 0,00 (abonada)"
                            : formatCurrencyBRL(
                                data.hotelBillingPreview.extraHoursTotal
                              )
                        })`
                      : ""}
                  </p>

                  <p className="font-semibold text-[#3E2723]">
                    Total apurado:{" "}
                    <span className="text-[#7C4A21]">
                      {formatCurrencyBRL(
                        waiveHotelExtraHours
                          ? data.hotelBillingPreview.daysTotal
                          : data.hotelBillingPreview.grandTotal
                      )}
                    </span>
                  </p>

                  {data.hotelBillingPreview.dailyCapApplied ? (
                    <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                      Teto de diária aplicado (mais econômico que cobrar horas
                      avulsas).
                    </p>
                  ) : null}

                  {data.hotelBillingPreview.extraHours > 0 &&
                  data.hotelBillingPreview.extraHoursTotal > 0 &&
                  data.canWaiveLateFee ? (
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 font-semibold text-[#3E2723]">
                      <input
                        type="checkbox"
                        checked={waiveHotelExtraHours}
                        onChange={(e) =>
                          setWaiveHotelExtraHours(e.target.checked)
                        }
                        className="h-4 w-4 accent-[#7C4A21]"
                      />
                      Abonar horas adicionais ({data.hotelBillingPreview.extraHours}h ={" "}
                      {formatCurrencyBRL(data.hotelBillingPreview.extraHoursTotal)})
                    </label>
                  ) : null}
                </div>
              ) : null}

              {/* Regra Justa de Taxa de Atraso Pós-Fechamento */}
              {data.lateFeePreview?.isAfterClosing ? (
                data.lateFeePreview.waivedByGateArrival ? (
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950">
                    <p className="font-bold">
                      Regra Justa de Portaria — Taxa de Atraso Abonada
                    </p>
                    <p className="mt-1">
                      {data.lateFeePreview.summaryMessage}
                    </p>
                  </div>
                ) : data.lateFeePreview.exemptByBenefit ? (
                  <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFF8E6] p-4 text-xs text-[#8A5A00]">
                    <p className="font-bold">
                      Saída após fechamento ({data.lateFeePreview.closingTime}) — Tutor Isento
                    </p>
                    <p className="mt-1">
                      {data.lateFeePreview.summaryMessage}
                    </p>
                  </div>
                ) : data.lateFeePreview.finalAmount > 0 ? (
                  <div className="space-y-2.5 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-xs text-amber-950">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold">
                        Saída Após Horário de Fechamento ({data.lateFeePreview.closingTime})
                      </p>
                      <span className="rounded-full bg-amber-700 px-2.5 py-0.5 font-bold text-white">
                        {waiveLateFee
                          ? "Abonada pelo Admin"
                          : `Taxa: ${formatCurrencyBRL(data.lateFeePreview.finalAmount)}`}
                      </span>
                    </div>
                    <p>
                      {data.lateFeePreview.summaryMessage} Valor apurado de{" "}
                      <strong>
                        {formatCurrencyBRL(data.lateFeePreview.finalAmount)}
                      </strong>{" "}
                      será lançado em aberto na conta do tutor (sem registro de chegada na portaria antes das{" "}
                      {data.lateFeePreview.closingTime}).
                    </p>
                    {data.canWaiveLateFee ? (
                      <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-amber-300 bg-white px-3 py-2 font-semibold text-[#3E2723]">
                        <input
                          type="checkbox"
                          checked={waiveLateFee}
                          onChange={(e) => setWaiveLateFee(e.target.checked)}
                          className="h-4 w-4 accent-[#7C4A21]"
                        />
                        Abonar / não cobrar taxa de atraso neste caso
                      </label>
                    ) : null}
                  </div>
                ) : null
              ) : null}

              {/* Checkbox De Acordo Obrigatório */}
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition ${
                  agreeConfirmed
                    ? "border-emerald-500 bg-emerald-50"
                    : "border-[#7C4A21]/40 bg-white"
                }`}
              >
                <input
                  type="checkbox"
                  checked={agreeConfirmed}
                  onChange={(e) => setAgreeConfirmed(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[#7C4A21]"
                />
                <span className="text-xs leading-relaxed font-semibold text-[#3E2723]">
                  Dou o de acordo: conferi a ficha de check-in, devolvi todos os pertences/medicamentos e confirmei quem está retirando o cão.
                </span>
              </label>

              {submitError ? (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-[#FDF3F2] px-3 py-2 text-xs font-semibold text-[#8E2A20]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E6D9C8] bg-white px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={handleConfirm}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#653B19] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isPending ? (
              "Concluindo Check-out..."
            ) : (
              <>
                {agreeConfirmed ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Confirmar Check-out Agora
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
