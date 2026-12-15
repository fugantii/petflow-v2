"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  BedDouble,
  CheckCircle2,
  Clock,
  Dog as DogIcon,
  Download,
  ExternalLink,
  FileText,
  Luggage,
  Phone,
  Pill,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  X,
} from "lucide-react";
import type { MedicationFormType } from "@prisma/client";
import { addMedicationToAttendanceAction } from "@/app/actions/attendance-actions";
import type { CheckinSheetData } from "@/lib/checkin-sheet";
import {
  ATTENDANCE_MODALITY_LABELS,
  DOG_SIZE_LABELS,
  MEDICATION_FORM_LABELS,
} from "@/lib/constants";
import { formatDateBR, formatShortDateBR, formatTimeSP } from "@/lib/date";

const DEFAULT_ADD_SCHEDULES: Record<number, string[]> = {
  1: ["08:00"],
  2: ["08:00", "20:00"],
  3: ["08:00", "14:00", "20:00"],
  4: ["07:00", "12:00", "17:00", "22:00"],
};

interface CheckinSheetModalProps {
  attendanceId: string | null;
  isTutorView?: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}

export function CheckinSheetModal({
  attendanceId,
  isTutorView = false,
  onClose,
  onUpdated,
}: CheckinSheetModalProps) {
  const [data, setData] = useState<CheckinSheetData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showAddMedForm, setShowAddMedForm] = useState(false);
  const [medName, setMedName] = useState("");
  const [timesPerDay, setTimesPerDay] = useState(1);
  const [schedules, setSchedules] = useState<string[]>([...DEFAULT_ADD_SCHEDULES[1]]);
  const [formType, setFormType] = useState<MedicationFormType>("COMPRIMIDO");
  const [dosage, setDosage] = useState("");
  const [medError, setMedError] = useState<string | null>(null);
  const [isSavingMed, startSavingMed] = useTransition();

  const loadSheet = useCallback(async (id: string) => {
    const endpoint = isTutorView
      ? `/api/tutor/stays/${id}/checkin-sheet`
      : `/api/attendance/${id}/checkin-sheet`;

    const res = await fetch(endpoint, { cache: "no-store" });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(body?.error || "Não foi possível carregar a ficha.");
    }
    return body as CheckinSheetData;
  }, [isTutorView]);

  useEffect(() => {
    if (!attendanceId) {
      setData(null);
      setError(null);
      setShowAddMedForm(false);
      setMedError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setShowAddMedForm(false);
    setMedError(null);

    loadSheet(attendanceId)
      .then((sheet) => {
        if (!cancelled) {
          setData(sheet);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Erro ao carregar a ficha de check-in."
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [attendanceId, loadSheet]);

  function resetAddMedForm() {
    setMedName("");
    setTimesPerDay(1);
    setSchedules([...DEFAULT_ADD_SCHEDULES[1]]);
    setFormType("COMPRIMIDO");
    setDosage("");
    setMedError(null);
  }

  function handleSaveMedication(e: React.FormEvent) {
    e.preventDefault();
    if (!attendanceId) return;
    setMedError(null);

    if (!medName.trim()) {
      setMedError("Informe o nome do remédio.");
      return;
    }
    if (schedules.length !== timesPerDay || schedules.some((s) => !s.trim())) {
      setMedError("Preencha todos os horários de aplicação.");
      return;
    }
    if (!dosage.trim()) {
      setMedError("Informe a dosagem do remédio.");
      return;
    }

    startSavingMed(async () => {
      const res = await addMedicationToAttendanceAction({
        attendanceId,
        medicationName: medName.trim(),
        timesPerDay: Number(timesPerDay),
        schedules,
        formType,
        dosage: dosage.trim(),
      });

      if (!res.ok) {
        setMedError(res.message);
        return;
      }

      try {
        const refreshed = await loadSheet(attendanceId);
        setData(refreshed);
      } catch {
        // Mantém estado atual se refresh falhar
      }
      resetAddMedForm();
      setShowAddMedForm(false);
      onUpdated?.();
    });
  }

  if (!attendanceId) return null;

  const printHref = isTutorView
    ? `/tutor/estadias/${attendanceId}/imprimir`
    : `/dashboard/checkin/${attendanceId}/imprimir`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3E2723]/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E6D9C8] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileText className="h-5 w-5 text-[#7C4A21]" />
            <div>
              <h3 className="text-base font-semibold text-[#3E2723]">
                Ficha Completa de Check-in
              </h3>
              <p className="text-xs text-[#6D4C41]">
                Registro de entrada, pertences, medicações e observações
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {data ? (
              <Link
                href={printHref}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir / Salvar PDF
              </Link>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white p-2 text-[#3E2723] hover:bg-[#FAF6F0]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loading ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-8 text-center text-sm text-[#6D4C41]">
              Carregando ficha de check-in...
            </div>
          ) : error ? (
            <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-[#FDF3F2] p-4 text-sm text-[#8E2A20]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : data ? (
            <>
              {/* Resumo do Cão e Modalidade */}
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {data.dog.photoUrl ? (
                      <Image
                        src={data.dog.photoUrl}
                        alt={data.dog.name}
                        width={56}
                        height={56}
                        unoptimized
                        className="h-14 w-14 rounded-full border border-[#E6D9C8] object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#E6D9C8] bg-[#FAF6F0] text-[#7C4A21]">
                        <DogIcon className="h-6 w-6" />
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-lg font-semibold text-[#3E2723]">
                          {data.dog.name}
                        </h4>
                        {data.attendance.modality === "HOTEL" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                            <BedDouble className="h-3 w-3" />
                            HOTEL
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            <Sun className="h-3 w-3" />
                            {ATTENDANCE_MODALITY_LABELS[
                              data.attendance.modality
                            ] ?? data.attendance.modality}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6D4C41]">
                        {data.dog.breed} •{" "}
                        {DOG_SIZE_LABELS[data.dog.size] ?? data.dog.size} •{" "}
                        {data.branch.name}
                      </p>
                    </div>
                  </div>

                  <div className="text-right text-xs text-[#6D4C41]">
                    <p className="font-semibold text-[#3E2723]">
                      Data: {formatDateBR(data.attendance.date)}
                    </p>
                    <p className="mt-0.5 flex items-center justify-end gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Entrada: {formatTimeSP(data.attendance.checkInAt)}
                      {data.attendance.checkOutAt
                        ? ` • Saída: ${formatTimeSP(data.attendance.checkOutAt)}`
                        : ""}
                    </p>
                  </div>
                </div>

                {data.attendance.checkoutBelongingsConfirmed ? (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                    <span>
                      Devolução de pertences e saída confirmadas por{" "}
                      {data.attendance.checkoutConfirmedByName || "Equipe"} às{" "}
                      {formatTimeSP(data.attendance.checkoutConfirmedAt)}
                    </span>
                  </div>
                ) : null}

                {data.dog.allergies ? (
                  <div className="mt-3 rounded-xl bg-[#FDF3F2] px-3 py-2 text-xs font-semibold text-[#8E2A20]">
                    Alergias registradas: {data.dog.allergies}
                  </div>
                ) : null}
              </div>

              {/* Contato de Emergência & Tutores */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
                  <h5 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                    <Phone className="h-3.5 w-3.5" />
                    Contato de Emergência
                  </h5>
                  <p className="text-sm font-semibold text-[#3E2723]">
                    {data.attendance.emergencyName ||
                      data.tutors[0]?.name ||
                      "Não informado"}
                  </p>
                  <p className="text-xs text-[#6D4C41]">
                    {data.attendance.emergencyPhone ||
                      data.tutors[0]?.phone ||
                      "Sem telefone"}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
                  <h5 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                    <UserCheck className="h-3.5 w-3.5" />
                    Tutores & Retirada Autorizada
                  </h5>
                  {data.tutors.length === 0 ? (
                    <p className="text-xs text-[#8D6E63]">Nenhum tutor vinculado.</p>
                  ) : (
                    <div className="space-y-1 text-xs text-[#6D4C41]">
                      {data.tutors.map((t) => (
                        <div key={t.id}>
                          <span className="font-semibold text-[#3E2723]">
                            {t.name}
                          </span>{" "}
                          ({t.phone})
                          {t.authorizedPickups ? (
                            <p className="text-[11px] text-[#7C4A21]">
                              Autorizados: {t.authorizedPickups}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Pertences e Recomendações */}
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 space-y-3">
                <h5 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                  <Luggage className="h-3.5 w-3.5" />
                  Pertences Conferidos na Entrada
                </h5>

                {data.attendance.belongings.length === 0 ? (
                  <p className="text-xs text-[#8D6E63]">
                    Nenhum pertence informado na entrada.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {data.attendance.belongings.map((item) => (
                      <span
                        key={item}
                        className="rounded-lg border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-1 text-xs font-medium text-[#3E2723]"
                      >
                        ✓ {item}
                      </span>
                    ))}
                  </div>
                )}

                {data.attendance.belongingsNotes ? (
                  <p className="rounded-xl bg-[#FAF6F0] px-3 py-2 text-xs text-[#3E2723]">
                    <span className="font-semibold">Obs. pertences:</span>{" "}
                    {data.attendance.belongingsNotes}
                  </p>
                ) : null}

                <div className="border-t border-[#EFE6DA] pt-3">
                  <h5 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Instruções & Recomendações do Tutor
                  </h5>
                  <p className="text-sm whitespace-pre-wrap text-[#3E2723]">
                    {data.attendance.tutorInstructions ||
                      "Nenhuma instrução adicional registrada."}
                  </p>
                </div>
              </div>

              {/* Anexo da Receita */}
              {data.attendance.prescriptionAttachmentUrl ? (
                <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                      <FileText className="h-3.5 w-3.5" />
                      Receita / Instrução Anexada (
                      {data.attendance.prescriptionAttachmentName || "Anexo"})
                    </h5>
                    <a
                      href={data.attendance.prescriptionAttachmentUrl}
                      download={
                        data.attendance.prescriptionAttachmentName ||
                        "receita-petflow"
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar Anexo
                    </a>
                  </div>

                  {data.attendance.prescriptionAttachmentType === "IMAGE" ? (
                    <div className="overflow-hidden rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={data.attendance.prescriptionAttachmentUrl}
                        alt="Receita anexada"
                        className="mx-auto max-h-72 w-auto object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center justify-between rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-3">
                      <span className="text-xs font-medium text-[#3E2723]">
                        Documento PDF anexado:{" "}
                        {data.attendance.prescriptionAttachmentName ||
                          "receita.pdf"}
                      </span>
                      <a
                        href={data.attendance.prescriptionAttachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C4A21] hover:underline"
                      >
                        Abrir PDF
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Medicações e Doses */}
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                    <Pill className="h-3.5 w-3.5" />
                    Medicações da Estadia ({data.medications.length})
                  </h5>

                  {!isTutorView && data.attendance.status === "PRESENT" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddMedForm((prev) => !prev);
                        setMedError(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-1 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      + Adicionar Medicação
                    </button>
                  ) : null}
                </div>

                {showAddMedForm && !isTutorView && data.attendance.status === "PRESENT" ? (
                  <form
                    onSubmit={handleSaveMedication}
                    className="space-y-3 rounded-xl border border-[#7C4A21]/30 bg-[#FAF6F0] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-[#3E2723]">
                        Novo Remédio para esta Estadia
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          resetAddMedForm();
                          setShowAddMedForm(false);
                        }}
                        className="cursor-pointer text-xs text-[#6D4C41] hover:underline"
                      >
                        Cancelar
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                          Nome do Remédio *
                        </label>
                        <input
                          type="text"
                          value={medName}
                          onChange={(e) => setMedName(e.target.value)}
                          placeholder="Ex.: Dipirona, Apoquel..."
                          className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs text-[#3E2723] outline-none focus:border-[#7C4A21]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                          Quantas vezes ao dia?
                        </label>
                        <select
                          value={timesPerDay}
                          onChange={(e) => {
                            const nextCount = Number(e.target.value);
                            const defaults =
                              DEFAULT_ADD_SCHEDULES[nextCount] ??
                              DEFAULT_ADD_SCHEDULES[1];
                            setTimesPerDay(nextCount);
                            setSchedules(
                              Array.from(
                                { length: nextCount },
                                (_, i) => schedules[i] || defaults[i] || "08:00"
                              )
                            );
                          }}
                          className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs text-[#3E2723] outline-none focus:border-[#7C4A21]"
                        >
                          <option value={1}>1x ao dia</option>
                          <option value={2}>2x ao dia</option>
                          <option value={3}>3x ao dia</option>
                          <option value={4}>4x ao dia</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {schedules.map((time, idx) => (
                        <div key={idx}>
                          <label className="mb-1 block text-[11px] font-medium text-[#6D4C41]">
                            Horário {idx + 1}
                          </label>
                          <input
                            type="time"
                            value={time}
                            onChange={(e) => {
                              const next = [...schedules];
                              next[idx] = e.target.value;
                              setSchedules(next);
                            }}
                            className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-1.5 text-xs text-[#3E2723] outline-none focus:border-[#7C4A21]"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                          Apresentação
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {(
                            [
                              { value: "GOTAS", label: "Gotas" },
                              { value: "COMPRIMIDO", label: "Comprimido" },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setFormType(opt.value)}
                              className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                                formType === opt.value
                                  ? "border-[#7C4A21] bg-[#7C4A21] text-white"
                                  : "border-[#DFD2C0] bg-white text-[#3E2723]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                          Dosagem *
                        </label>
                        <input
                          type="text"
                          value={dosage}
                          onChange={(e) => setDosage(e.target.value)}
                          placeholder={
                            formType === "GOTAS"
                              ? "Ex.: 10 gotas"
                              : "Ex.: 1 comprimido"
                          }
                          className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs text-[#3E2723] outline-none focus:border-[#7C4A21]"
                        />
                      </div>
                    </div>

                    {medError ? (
                      <p className="text-xs font-semibold text-[#8E2A20]">
                        {medError}
                      </p>
                    ) : null}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isSavingMed}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                      >
                        {isSavingMed ? "Salvando..." : "Salvar Medicação"}
                      </button>
                    </div>
                  </form>
                ) : null}

                {data.medications.length === 0 ? (
                  <p className="text-xs text-[#8D6E63]">
                    Nenhuma medicação registrada para esta entrada.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.medications.map((med) => (
                      <div
                        key={med.id}
                        className="rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#3E2723]">
                              Remédio {med.slotIndex}: {med.medicationName}
                            </p>
                            <p className="text-xs text-[#6D4C41]">
                              {MEDICATION_FORM_LABELS[med.formType] ??
                                med.formType}{" "}
                              • Dosagem: <strong>{med.dosage}</strong> •{" "}
                              {med.timesPerDay}x ao dia (
                              {med.schedules.join(", ")})
                            </p>
                          </div>
                        </div>

                        {med.doseLogs.length > 0 ? (
                          <div className="space-y-1.5 border-t border-[#E6D9C8] pt-2">
                            {med.doseLogs.map((log) => (
                              <div
                                key={log.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-xs"
                              >
                                <span className="font-medium text-[#3E2723]">
                                  {formatShortDateBR(log.scheduledDate)} às{" "}
                                  {log.scheduledTime}
                                </span>

                                {log.administeredAt ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Aplicado por{" "}
                                    {log.administeredByName || "Equipe"} às{" "}
                                    {formatTimeSP(log.administeredAt)}
                                  </span>
                                ) : (
                                  <span className="rounded bg-[#FAF6F0] px-2 py-0.5 text-[11px] font-medium text-[#6D4C41]">
                                    Aguardando horário
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {data.attendance.adaptationReport ? (
                <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4">
                  <h5 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                    Relatório Comportamental (Adaptação)
                  </h5>
                  <p className="text-sm whitespace-pre-wrap text-[#3E2723]">
                    {data.attendance.adaptationReport}
                  </p>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
