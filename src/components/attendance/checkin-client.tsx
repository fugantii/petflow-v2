"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BedDouble,
  CheckCircle2,
  Clock,
  Dog as DogIcon,
  FileText,
  Luggage,
  Paperclip,
  Phone,
  Pill,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";
import type { AttendanceModality, MedicationFormType } from "@prisma/client";
import { performCheckinAction } from "@/app/actions/attendance-actions";
import {
  ATTENDANCE_MODALITY_OPTIONS,
  BELONGING_OPTIONS,
  DOG_SIZE_LABELS,
} from "@/lib/constants";
import { formatShortDateBR, getWeekdayFromDateString } from "@/lib/date";

export interface CheckinDogOption {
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
  primaryTutorName: string;
  primaryTutorPhone: string;
  allTutorNames: string;
  isExpectedToday: boolean;
  hasExpectedDaycareAttendance: boolean;
  hasExpectedReplacementAttendance?: boolean;
  alreadyPresentToday: boolean;
  hotelReservation: {
    id: string;
    checkInDate: string;
    checkOutDate: string;
    status: string;
  } | null;
}

interface MedicationDraft {
  medicationName: string;
  timesPerDay: number;
  schedules: string[];
  formType: MedicationFormType;
  dosage: string;
}

const DEFAULT_SCHEDULES: Record<number, string[]> = {
  1: ["08:00"],
  2: ["08:00", "20:00"],
  3: ["08:00", "14:00", "20:00"],
  4: ["07:00", "12:00", "17:00", "22:00"],
};

function createEmptyMedicationDraft(): MedicationDraft {
  return {
    medicationName: "",
    timesPerDay: 1,
    schedules: [...DEFAULT_SCHEDULES[1]],
    formType: "COMPRIMIDO",
    dosage: "",
  };
}

function resizeScheduleList(current: string[], nextCount: number): string[] {
  const defaults = DEFAULT_SCHEDULES[nextCount] ?? DEFAULT_SCHEDULES[1];
  return Array.from({ length: nextCount }, (_, idx) => current[idx] || defaults[idx] || "08:00");
}

async function optimizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Arquivo de imagem inválido."));
      img.onload = () => {
        const maxSide = 1400;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Falha ao processar imagem."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.8);
        resolve(compressed);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

interface MedicationSlotCardProps {
  slotNumber: 1 | 2;
  required?: boolean;
  value: MedicationDraft;
  onChange: (next: MedicationDraft) => void;
}

function MedicationSlotCard({
  slotNumber,
  required = false,
  value,
  onChange,
}: MedicationSlotCardProps) {
  return (
    <div className="rounded-2xl border border-[#DFD2C0] bg-[#FAF6F0]/80 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#7C4A21] text-white">
            <Pill className="h-3.5 w-3.5" />
          </div>
          <h4 className="text-sm font-semibold text-[#3E2723]">
            Remédio {slotNumber}{" "}
            <span className="text-xs font-normal text-[#6D4C41]">
              {required ? "(obrigatório)" : "(opcional)"}
            </span>
          </h4>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
            Nome do Remédio {slotNumber}
            {required ? " *" : ""}
          </label>
          <input
            type="text"
            value={value.medicationName}
            onChange={(e) =>
              onChange({ ...value, medicationName: e.target.value })
            }
            placeholder="Ex.: Apoquel 5,4mg, Dipirona..."
            className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
            Quantas vezes ao dia?
          </label>
          <select
            value={value.timesPerDay}
            onChange={(e) => {
              const count = Number(e.target.value);
              onChange({
                ...value,
                timesPerDay: count,
                schedules: resizeScheduleList(value.schedules, count),
              });
            }}
            className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
          >
            <option value={1}>1x ao dia</option>
            <option value={2}>2x ao dia</option>
            <option value={3}>3x ao dia</option>
            <option value={4}>4x ao dia</option>
          </select>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold text-[#3E2723]">
          Horários de administração ({value.timesPerDay}x ao dia)
        </p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {value.schedules.map((time, idx) => (
            <div key={idx}>
              <label className="mb-1 block text-[11px] font-medium text-[#6D4C41]">
                Horário {idx + 1}
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => {
                  const updated = [...value.schedules];
                  updated[idx] = e.target.value;
                  onChange({ ...value, schedules: updated });
                }}
                className="w-full rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
              />
            </div>
          ))}
        </div>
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
            ).map((opt) => {
              const active = value.formType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...value, formType: opt.value })}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? "border-[#7C4A21] bg-[#7C4A21] text-white"
                      : "border-[#DFD2C0] bg-white text-[#3E2723] hover:bg-[#EFE6DA]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
            Dosagem
          </label>
          <input
            type="text"
            value={value.dosage}
            onChange={(e) => onChange({ ...value, dosage: e.target.value })}
            placeholder={
              value.formType === "GOTAS"
                ? "Ex.: 10 gotas"
                : "Ex.: 1/2 comprimido"
            }
            className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
          />
        </div>
      </div>
    </div>
  );
}

type ModalitySuggestionReason =
  | "HOTEL_RESERVATION"
  | "APPROVED_REPLACEMENT"
  | "FIXED_DAYCARE"
  | "DEFAULT_HOTEL";

function resolveSuggestedModality(
  dog: CheckinDogOption | null,
  targetDate: string
): { modality: AttendanceModality; reason: ModalitySuggestionReason } {
  if (!dog) {
    return { modality: "HOTEL", reason: "DEFAULT_HOTEL" };
  }

  // Prioridade 1: Reserva de Hotel ativa/confirmada (CONFIRMED ou CHECKED_IN) cobrindo a data
  const hasConfirmedHotelReservation =
    dog.hotelReservation !== null &&
    (dog.hotelReservation.status === "CONFIRMED" ||
      dog.hotelReservation.status === "CHECKED_IN");

  if (hasConfirmedHotelReservation) {
    return { modality: "HOTEL", reason: "HOTEL_RESERVATION" };
  }

  // Prioridade 2: Reposição aprovada para hoje
  if (dog.hasExpectedReplacementAttendance) {
    return { modality: "REPLACEMENT", reason: "APPROVED_REPLACEMENT" };
  }

  // Prioridade 3: Dia fixo hoje (America/Sao_Paulo) ou Attendance EXPECTED de creche
  const weekday = getWeekdayFromDateString(targetDate);
  const isFixedDayToday = dog.fixedWeekdays.includes(weekday);
  if (isFixedDayToday || dog.hasExpectedDaycareAttendance) {
    return { modality: "DAYCARE", reason: "FIXED_DAYCARE" };
  }

  // Prioridade 4: Demais casos mantém padrão HOTEL
  return { modality: "HOTEL", reason: "DEFAULT_HOTEL" };
}

interface CheckinClientProps {
  dogs: CheckinDogOption[];
  initialDate: string;
  initialTime: string;
  initialDogId?: string;
}

export function CheckinClient({
  dogs,
  initialDate,
  initialTime,
  initialDogId,
}: CheckinClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const preselectedDog =
    (initialDogId ? dogs.find((d) => d.id === initialDogId) : null) ??
    dogs.find((d) => d.isExpectedToday && !d.alreadyPresentToday) ??
    null;

  const [search, setSearch] = useState("");
  const [selectedDogId, setSelectedDogId] = useState<string>(
    preselectedDog?.id ?? ""
  );
  const [date, setDate] = useState(initialDate);
  const [checkInTime, setCheckInTime] = useState(initialTime);

  const initialSuggestion = resolveSuggestedModality(
    preselectedDog,
    initialDate
  );

  // Prioriza Hotel se houver reserva confirmada, Creche se for dia fixo/esperado, senão Hotel
  const [modality, setModality] = useState<AttendanceModality>(
    initialSuggestion.modality
  );
  const [suggestionReason, setSuggestionReason] =
    useState<ModalitySuggestionReason>(initialSuggestion.reason);

  const [emergencyName, setEmergencyName] = useState(
    preselectedDog?.primaryTutorName ?? ""
  );
  const [emergencyPhone, setEmergencyPhone] = useState(
    preselectedDog?.primaryTutorPhone ?? ""
  );

  const [belongings, setBelongings] = useState<string[]>([]);
  const [belongingsNotes, setBelongingsNotes] = useState("");
  const [tutorInstructions, setTutorInstructions] = useState("");

  const [medication1, setMedication1] = useState<MedicationDraft>(
    createEmptyMedicationDraft
  );
  const [medication2, setMedication2] = useState<MedicationDraft>(
    createEmptyMedicationDraft
  );

  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentType, setAttachmentType] = useState<
    "IMAGE" | "DOCUMENT" | null
  >(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
    attendanceId?: string;
  } | null>(null);

  const selectedDog = useMemo(
    () => dogs.find((d) => d.id === selectedDogId) ?? null,
    [dogs, selectedDogId]
  );

  const filteredDogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? dogs.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.allTutorNames.toLowerCase().includes(q) ||
            d.breed.toLowerCase().includes(q)
        )
      : dogs;

    // Prioriza esperados hoje que ainda não entraram, depois os demais
    return [...list].sort((a, b) => {
      if (a.isExpectedToday !== b.isExpectedToday) {
        return a.isExpectedToday ? -1 : 1;
      }
      if (a.alreadyPresentToday !== b.alreadyPresentToday) {
        return a.alreadyPresentToday ? 1 : -1;
      }
      return a.name.localeCompare(b.name, "pt-BR");
    });
  }, [dogs, search]);

  const expectedCount = useMemo(
    () => dogs.filter((d) => d.isExpectedToday).length,
    [dogs]
  );

  function handleSelectDog(dog: CheckinDogOption) {
    setSelectedDogId(dog.id);
    const suggestion = resolveSuggestedModality(dog, date);
    setModality(suggestion.modality);
    setSuggestionReason(suggestion.reason);
    setEmergencyName(dog.primaryTutorName);
    setEmergencyPhone(dog.primaryTutorPhone);
    setCheckInTime(initialTime);
    setFeedback(null);
  }

  function toggleBelonging(item: string) {
    setBelongings((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  }

  async function handleAttachmentChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf = file.type === "application/pdf";
    const isImage = file.type.startsWith("image/");

    if (!isPdf && !isImage) {
      setFeedback({
        type: "error",
        text: "Envie apenas imagem (JPG, PNG, WEBP) ou PDF.",
      });
      return;
    }

    try {
      if (isImage) {
        if (file.size > 12 * 1024 * 1024) {
          setFeedback({
            type: "error",
            text: "A imagem original é muito grande (máximo 12MB).",
          });
          return;
        }
        const optimized = await optimizeImageToDataUrl(file);
        if (optimized.length > 3_500_000) {
          setFeedback({
            type: "error",
            text: "Imagem ainda muito pesada após otimização. Escolha uma foto menor.",
          });
          return;
        }
        setAttachmentUrl(optimized);
        setAttachmentName(file.name);
        setAttachmentType("IMAGE");
        setFeedback(null);
      } else {
        if (file.size > 2 * 1024 * 1024) {
          setFeedback({
            type: "error",
            text: "O PDF excede o limite seguro de 2MB. Compacte o arquivo ou envie uma foto da receita.",
          });
          return;
        }
        const dataUrl = await fileToDataUrl(file);
        setAttachmentUrl(dataUrl);
        setAttachmentName(file.name);
        setAttachmentType("DOCUMENT");
        setFeedback(null);
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Erro ao processar o anexo da receita.",
      });
    }
  }

  function clearAttachment() {
    setAttachmentUrl(null);
    setAttachmentName(null);
    setAttachmentType(null);
  }

  function validateDraftMedication(
    draft: MedicationDraft,
    label: string
  ): string | null {
    if (!draft.medicationName.trim()) {
      return `Preencha o nome do ${label}.`;
    }
    const count = Number(draft.timesPerDay);
    if (draft.schedules.length !== count || draft.schedules.some((s) => !s.trim())) {
      return `Preencha todos os ${count} horário(s) do ${label}.`;
    }
    if (!draft.dosage.trim()) {
      return `Informe a dosagem do ${label}.`;
    }
    return null;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDog) {
      setFeedback({
        type: "error",
        text: "Selecione um cão antes de confirmar o check-in.",
      });
      return;
    }

    const hasMedicationsChip = belongings.includes("Medicamentos");
    const hasMed1Typed = medication1.medicationName.trim().length > 0;
    const hasMedications = hasMedicationsChip || hasMed1Typed;

    const structuredMedications: {
      slotIndex: number;
      medicationName: string;
      timesPerDay: number;
      schedules: string[];
      formType: MedicationFormType;
      dosage: string;
    }[] = [];

    if (hasMedications) {
      const err1 = validateDraftMedication(medication1, "Remédio 1");
      if (err1) {
        setFeedback({ type: "error", text: err1 });
        return;
      }
      structuredMedications.push({
        slotIndex: 1,
        medicationName: medication1.medicationName.trim(),
        timesPerDay: Number(medication1.timesPerDay),
        schedules: [...medication1.schedules],
        formType: medication1.formType,
        dosage: medication1.dosage.trim(),
      });

      if (medication2.medicationName.trim().length > 0) {
        const err2 = validateDraftMedication(medication2, "Remédio 2");
        if (err2) {
          setFeedback({ type: "error", text: err2 });
          return;
        }
        structuredMedications.push({
          slotIndex: 2,
          medicationName: medication2.medicationName.trim(),
          timesPerDay: Number(medication2.timesPerDay),
          schedules: [...medication2.schedules],
          formType: medication2.formType,
          dosage: medication2.dosage.trim(),
        });
      }
    }

    const finalBelongings =
      hasMedications && !hasMedicationsChip
        ? [...belongings, "Medicamentos"]
        : [...belongings];

    startTransition(async () => {
      const res = await performCheckinAction({
        dogId: selectedDog.id,
        date,
        checkInTime: checkInTime ? checkInTime.slice(0, 5) : undefined,
        modality,
        belongings: finalBelongings,
        belongingsNotes,
        tutorInstructions,
        emergencyName,
        emergencyPhone,
        prescriptionAttachmentUrl: attachmentUrl,
        prescriptionAttachmentName: attachmentName,
        prescriptionAttachmentType: attachmentType,
        medications: structuredMedications,
      });

      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
        return;
      }

      setFeedback({
        type: "success",
        text: res.message,
        attendanceId: res.attendanceId,
      });

      // Reseta campos específicos mantendo navegação fluida
      setBelongings([]);
      setBelongingsNotes("");
      setTutorInstructions("");
      setMedication1(createEmptyMedicationDraft());
      setMedication2(createEmptyMedicationDraft());
      clearAttachment();
      router.push("/dashboard/presenca");
      router.refresh();
    });
  }

  const showMedicationsPanel = belongings.includes("Medicamentos");
  const showMedication2 = medication1.medicationName.trim().length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#3E2723]">
            Check-in / Recepção
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Registre entrada, modalidade, pertences, receituário estruturado e anexo da receita.
          </p>
        </div>

        <Link
          href="/dashboard/presenca"
          className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0]"
        >
          Ver Presença do Dia
        </Link>
      </div>

      {feedback ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-[#FDF3F2] text-[#8E2A20]"
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>

          {feedback.type === "success" && feedback.attendanceId ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/dashboard/checkin/${feedback.attendanceId}/imprimir`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir / PDF
              </Link>
              <Link
                href="/dashboard/presenca"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#653B19]"
              >
                Ir para Presença do Dia
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Coluna Esquerda: Seleção de Cão */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#3E2723]">
                Selecionar Cão
              </h3>
              <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-medium text-[#7C4A21]">
                {expectedCount} esperados hoje
              </span>
            </div>

            <div className="relative mb-3">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por cão, tutor ou raça..."
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] py-2 pr-3 pl-9 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21] focus:bg-white"
              />
            </div>

            <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {filteredDogs.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#8D6E63]">
                  Nenhum cão encontrado nesta filial.
                </p>
              ) : (
                filteredDogs.map((dog) => {
                  const isSelected = dog.id === selectedDogId;
                  return (
                    <button
                      key={dog.id}
                      type="button"
                      onClick={() => handleSelectDog(dog)}
                      className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                        isSelected
                          ? "border-[#7C4A21] bg-[#FAF6F0] ring-1 ring-[#7C4A21]"
                          : "border-[#EFE6DA] bg-white hover:bg-[#FAF6F0]/60"
                      }`}
                    >
                      {dog.photoUrl ? (
                        <Image
                          src={dog.photoUrl}
                          alt={dog.name}
                          width={40}
                          height={40}
                          unoptimized
                          className="h-10 w-10 shrink-0 rounded-full border border-[#E6D9C8] object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E6D9C8] bg-[#FAF6F0] text-[#7C4A21]">
                          <DogIcon className="h-5 w-5" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-[#3E2723]">
                            {dog.name}
                          </span>
                          {dog.hotelReservation ? (
                            <span className="rounded-md bg-amber-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Hotel
                            </span>
                          ) : dog.isExpectedToday ? (
                            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Esperado
                            </span>
                          ) : null}
                          {dog.alreadyPresentToday ? (
                            <span className="rounded-md bg-[#EFE6DA] px-1.5 py-0.5 text-[10px] font-semibold text-[#6D4C41]">
                              Já entrou
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-[#6D4C41]">
                          Tutor: {dog.primaryTutorName || "Sem tutor"}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Coluna Direita: Ficha de Check-in */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 lg:col-span-8"
        >
          {!selectedDog ? (
            <div className="rounded-2xl border border-[#E6D9C8] bg-white p-8 text-center shadow-xs">
              <DogIcon className="mx-auto h-10 w-10 text-[#8D6E63]" />
              <h3 className="mt-3 text-base font-semibold text-[#3E2723]">
                Selecione um cão à esquerda
              </h3>
              <p className="mt-1 text-sm text-[#6D4C41]">
                Você pode buscar por nome do cão ou tutor, ou escolher na lista de esperados hoje.
              </p>
            </div>
          ) : (
            <>
              {/* Cabeçalho do cão selecionado + Modalidade */}
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {selectedDog.photoUrl ? (
                      <Image
                        src={selectedDog.photoUrl}
                        alt={selectedDog.name}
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
                        <h3 className="text-lg font-semibold text-[#3E2723]">
                          {selectedDog.name}
                        </h3>
                        <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-medium text-[#7C4A21]">
                          {DOG_SIZE_LABELS[selectedDog.size] ?? selectedDog.size}
                        </span>
                      </div>
                      <p className="text-xs text-[#6D4C41]">
                        {selectedDog.breed} • Tutor principal:{" "}
                        {selectedDog.primaryTutorName || "Não informado"}
                      </p>
                    </div>
                  </div>

                  {selectedDog.allergies ? (
                    <span className="rounded-xl bg-[#FDF3F2] px-3 py-1.5 text-xs font-semibold text-[#8E2A20]">
                      Alergia: {selectedDog.allergies}
                    </span>
                  ) : null}
                </div>

                {selectedDog.alreadyPresentToday ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3.5 py-2.5 text-xs font-medium text-[#6D4C41]">
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#7C4A21]" />
                    <span>
                      Este cão já possui check-in em andamento hoje — ao confirmar, os pertences, instruções e medicações desta estadia serão atualizados.
                    </span>
                  </div>
                ) : null}

                {selectedDog.hotelReservation ? (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                    <BedDouble className="h-4 w-4 shrink-0 text-amber-700" />
                    Reserva de Hotel identificada (prev. saída{" "}
                    {formatShortDateBR(selectedDog.hotelReservation.checkOutDate)})
                  </div>
                ) : null}

                {/* Modalidade */}
                <div>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <label className="text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
                      Modalidade da Entrada
                    </label>
                    {suggestionReason === "FIXED_DAYCARE" &&
                    modality === "DAYCARE" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                        Dia fixo hoje — ficha direcionada automaticamente para Creche.
                      </span>
                    ) : null}
                    {suggestionReason === "HOTEL_RESERVATION" &&
                    modality === "HOTEL" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
                        Reserva de Hotel identificada para hoje — modalidade Hotel selecionada.
                      </span>
                    ) : null}
                    {suggestionReason === "APPROVED_REPLACEMENT" &&
                    modality === "REPLACEMENT" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-900">
                        Reposição aprovada para hoje
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ATTENDANCE_MODALITY_OPTIONS.map((opt) => {
                      const active = modality === opt.value;
                      const isHotel = opt.value === "HOTEL";
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setModality(opt.value)}
                          className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                            active
                              ? isHotel
                                ? "border-amber-600 bg-amber-600 text-white shadow-xs"
                                : "border-[#7C4A21] bg-[#7C4A21] text-white shadow-xs"
                              : "border-[#DFD2C0] bg-[#FAF6F0] text-[#3E2723] hover:bg-[#EFE6DA]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-xs text-[#6D4C41]">
                    {modality === "HOTEL"
                      ? "Hotel habilita automaticamente Café, Almoço e Jantar no diário da estadia."
                      : `Refeições conforme ficha do cão (${
                          [
                            selectedDog.hasBreakfast ? "Café" : null,
                            selectedDog.hasLunch ? "Almoço" : null,
                            selectedDog.hasDinner ? "Jantar" : null,
                          ]
                            .filter(Boolean)
                            .join(", ") || "nenhuma marcada"
                        }).`}
                  </p>
                </div>

                {/* Data, Horário e Contato de Emergência */}
                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                      Data
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#3E2723]">
                      <Clock className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Horário Entrada
                    </label>
                    <input
                      type="time"
                      value={checkInTime}
                      onChange={(e) => setCheckInTime(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#3E2723]">
                      <UserCheck className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Contato Emergência
                    </label>
                    <input
                      type="text"
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                      placeholder="Nome do responsável"
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#3E2723]">
                      <Phone className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Telefone Emergência
                    </label>
                    <input
                      type="text"
                      value={emergencyPhone}
                      onChange={(e) => setEmergencyPhone(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                    />
                  </div>
                </div>
              </div>

              {/* Pertences & Receituário Dinâmico */}
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2">
                  <Luggage className="h-4 w-4 text-[#7C4A21]" />
                  <h3 className="text-base font-semibold text-[#3E2723]">
                    Pertences Recebidos na Entrada
                  </h3>
                </div>

                <div className="flex flex-wrap gap-2">
                  {BELONGING_OPTIONS.map((item) => {
                    const checked = belongings.includes(item);
                    const isMed = item === "Medicamentos";
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleBelonging(item)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                          checked
                            ? isMed
                              ? "border-amber-600 bg-amber-600 text-white"
                              : "border-[#7C4A21] bg-[#7C4A21] text-white"
                            : "border-[#DFD2C0] bg-[#FAF6F0] text-[#3E2723] hover:bg-[#EFE6DA]"
                        }`}
                      >
                        {isMed ? <Pill className="h-3.5 w-3.5" /> : null}
                        {item}
                      </button>
                    );
                  })}
                </div>

                {showMedicationsPanel ? (
                  <div className="space-y-4 border-t border-[#EFE6DA] pt-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                        Receituário Estruturado da Estadia
                      </p>
                      <span className="text-[11px] text-[#6D4C41]">
                        Gera automaticamente os horários de aplicação
                      </span>
                    </div>

                    <MedicationSlotCard
                      slotNumber={1}
                      required
                      value={medication1}
                      onChange={setMedication1}
                    />

                    {showMedication2 ? (
                      <MedicationSlotCard
                        slotNumber={2}
                        value={medication2}
                        onChange={setMedication2}
                      />
                    ) : (
                      <p className="text-xs text-[#8D6E63]">
                        Dica: ao preencher o nome do Remédio 1, o card opcional do Remédio 2 será liberado automaticamente.
                      </p>
                    )}
                  </div>
                ) : null}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                    Observações sobre os pertences (belongingsNotes)
                  </label>
                  <input
                    type="text"
                    value={belongingsNotes}
                    onChange={(e) => setBelongingsNotes(e.target.value)}
                    placeholder="Ex.: Mochila azul, 4 potes de ração porcionada, cobertor bege..."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                  />
                </div>
              </div>

              {/* Recomendações do Tutor & Anexo */}
              <div className="rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#7C4A21]" />
                  <h3 className="text-base font-semibold text-[#3E2723]">
                    Recomendações do Tutor & Anexo de Receita
                  </h3>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#3E2723]">
                    Recomendações e instruções do tutor para a hospedagem/dia
                  </label>
                  <textarea
                    rows={3}
                    value={tutorInstructions}
                    onChange={(e) => setTutorInstructions(e.target.value)}
                    placeholder="Ex.: Dar ração umedecida com água morna, evitar sol forte após as 11h, dorme com a mantinha..."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#3E2723]">
                    Anexar foto ou PDF da receita / instrução escrita (opcional)
                  </label>

                  {!attachmentUrl ? (
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#C7B39B] bg-[#FAF6F0] px-4 py-4 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]">
                      <Upload className="h-4 w-4" />
                      Selecionar imagem ou PDF (máx. 2MB PDF / fotos otimizadas)
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleAttachmentChange}
                        className="hidden"
                      />
                    </label>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] p-3">
                      <div className="flex items-center gap-2.5">
                        {attachmentType === "IMAGE" ? (
                          <Paperclip className="h-4 w-4 text-[#7C4A21]" />
                        ) : (
                          <FileText className="h-4 w-4 text-[#7C4A21]" />
                        )}
                        <div>
                          <p className="text-xs font-semibold text-[#3E2723]">
                            {attachmentName}
                          </p>
                          <p className="text-[11px] text-[#6D4C41]">
                            {attachmentType === "IMAGE"
                              ? "Imagem otimizada pronta para salvar"
                              : "Documento PDF pronto para salvar"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={clearAttachment}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#8E2A20] hover:bg-[#FDF3F2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remover
                      </button>
                    </div>
                  )}
                </div>

                {feedback && feedback.type === "error" ? (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-[#FDF3F2] px-3.5 py-2.5 text-xs font-semibold text-[#8E2A20]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{feedback.text}</span>
                  </div>
                ) : null}

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#653B19] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {isPending
                      ? "Registrando Check-in..."
                      : `Confirmar Check-in (${
                          ATTENDANCE_MODALITY_OPTIONS.find(
                            (o) => o.value === modality
                          )?.label ?? modality
                        })`}
                  </button>
                </div>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
