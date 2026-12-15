"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  Clock,
  Dog as DogIcon,
  ExternalLink,
  FileText,
  Pill,
  Sun,
} from "lucide-react";
import type { AttendanceModality, MedicationFormType } from "@prisma/client";
import { administerMedicationDoseAction } from "@/app/actions/diary-actions";
import { CheckinSheetModal } from "@/components/attendance/checkin-sheet-modal";
import { MEDICATION_FORM_LABELS } from "@/lib/constants";
import { formatTimeSP } from "@/lib/date";

export interface MedicationDoseItem {
  id: string;
  attendanceId: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  dogPhotoUrl: string | null;
  modality: AttendanceModality;
  medicationName: string;
  formType: MedicationFormType;
  dosage: string;
  scheduledDate: string;
  scheduledTime: string;
  scheduledDateTime: string;
  administeredAt: string | null;
  administeredByName: string | null;
  prescriptionAttachmentUrl: string | null;
  prescriptionAttachmentName: string | null;
}

interface MedicationClientProps {
  doses: MedicationDoseItem[];
  branchName: string;
  todayFormatted: string;
  medicationAdminAlertMinutes: number;
}

export function MedicationClient({
  doses: initialDoses,
  branchName,
  todayFormatted,
  medicationAdminAlertMinutes,
}: MedicationClientProps) {
  const router = useRouter();
  const [doses, setDoses] = useState<MedicationDoseItem[]>(initialDoses);
  const [loadingDoseId, setLoadingDoseId] = useState<string | null>(null);
  const [selectedSheetId, setSelectedSheetId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setDoses(initialDoses);
  }, [initialDoses]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(timer);
  }, []);

  async function handleAdminister(doseId: string) {
    setFeedback(null);
    setLoadingDoseId(doseId);
    const res = await administerMedicationDoseAction(doseId);
    setLoadingDoseId(null);

    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      window.dispatchEvent(new Event("petflow-alerts-refresh"));
      router.refresh();
    }
  }

  const pendingCount = doses.filter((d) => !d.administeredAt).length;
  const appliedCount = doses.length - pendingCount;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
              <Pill className="h-5 w-5 text-[#7C4A21]" />
              Medicação do Dia
            </h2>
            <p className="mt-0.5 text-sm text-[#6D4C41]">
              {branchName} • {todayFormatted} — Ordem cronológica de todas as doses dos cães presentes (Creche e Hotel).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
              Pendentes: {pendingCount}
            </span>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">
              Aplicadas: {appliedCount}
            </span>
          </div>
        </div>
      </div>

      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.ok
              ? "border-[#CFE2C8] bg-[#F3F9F0] text-[#2B5924]"
              : "border-[#E5B8B2] bg-[#FDF3F2] text-[#8E2A20]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {doses.length === 0 ? (
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-10 text-center">
          <Pill className="mx-auto h-10 w-10 text-[#8D6E63]" />
          <h3 className="mt-3 text-base font-semibold text-[#3E2723]">
            Nenhuma medicação prevista para hoje
          </h3>
          <p className="mt-1 text-sm text-[#6D4C41]">
            As medicações cadastradas no Check-in dos cães presentes aparecem automaticamente aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {doses.map((dose) => {
            const isApplied = Boolean(dose.administeredAt);
            const scheduledMs = new Date(dose.scheduledDateTime).getTime();
            const diffMin = Math.floor((nowMs - scheduledMs) / 60_000);

            const isOverdue = !isApplied && diffMin > 15;
            const isDueNow = !isApplied && diffMin >= 0 && diffMin <= 15;
            const isAdminEscalated =
              !isApplied && diffMin >= medicationAdminAlertMinutes;

            return (
              <div
                key={dose.id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 shadow-xs ${
                  isApplied
                    ? "border-[#CFE2C8] bg-[#FFFFFF]"
                    : isOverdue
                      ? "border-2 border-red-400 bg-red-50/70"
                      : isDueNow
                        ? "border-2 border-amber-400 bg-amber-50/80"
                        : "border-[#E6D9C8] bg-[#FFFFFF]"
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <div
                    className={`flex shrink-0 flex-col items-center justify-center rounded-xl px-3 py-2 text-center ${
                      isApplied
                        ? "bg-emerald-100 text-emerald-800"
                        : isOverdue
                          ? "bg-red-600 text-white"
                          : isDueNow
                            ? "bg-amber-600 text-white"
                            : "bg-[#FAF6F0] text-[#7C4A21]"
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span className="mt-0.5 text-sm font-bold">
                      {dose.scheduledTime}
                    </span>
                  </div>

                  {dose.dogPhotoUrl ? (
                    <Image
                      src={dose.dogPhotoUrl}
                      alt={dose.dogName}
                      width={48}
                      height={48}
                      unoptimized
                      className="h-12 w-12 shrink-0 rounded-full border border-[#E6D9C8] object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E6D9C8] bg-[#FAF6F0] text-[#7C4A21]">
                      <DogIcon className="h-5 w-5" />
                    </div>
                  )}

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#3E2723]">
                        {dose.dogName}
                      </h3>

                      {dose.modality === "HOTEL" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          <BedDouble className="h-3 w-3" />
                          HOTEL
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <Sun className="h-3 w-3" />
                          Creche
                        </span>
                      )}

                      {isApplied ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Aplicado por {dose.administeredByName || "Equipe"} às{" "}
                          {formatTimeSP(dose.administeredAt)}
                        </span>
                      ) : isOverdue ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          <AlertTriangle className="h-3 w-3" />
                          Atrasado (+{diffMin} min
                          {isAdminEscalated ? " • Alerta Admin" : ""})
                        </span>
                      ) : isDueNow ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          <Clock className="h-3 w-3" />
                          Na Hora
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D4C41]">
                          Aguardando
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-medium text-[#3E2723]">
                      <span className="text-[#7C4A21]">
                        {dose.medicationName}
                      </span>{" "}
                      • {MEDICATION_FORM_LABELS[dose.formType] ?? dose.formType}{" "}
                      • Dosagem: <strong>{dose.dosage}</strong>
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedSheetId(dose.attendanceId)}
                        className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#7C4A21] hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Abrir Ficha de Check-in
                      </button>

                      {dose.prescriptionAttachmentUrl ? (
                        <a
                          href={dose.prescriptionAttachmentUrl}
                          target="_blank"
                          rel="noreferrer"
                          download={
                            dose.prescriptionAttachmentName || "receita-petflow"
                          }
                          className="inline-flex items-center gap-1 font-semibold text-[#5D4037] hover:text-[#7C4A21] hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Ver Receita Anexada
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>

                {!isApplied ? (
                  <button
                    type="button"
                    disabled={loadingDoseId === dose.id}
                    onClick={() => void handleAdminister(dose.id)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#653B19] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {loadingDoseId === dose.id
                      ? "Registrando..."
                      : "Marcar como Remédio Dado"}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <CheckinSheetModal
        attendanceId={selectedSheetId}
        onClose={() => setSelectedSheetId(null)}
        onUpdated={() => router.refresh()}
      />
    </div>
  );
}
