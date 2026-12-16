"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  BookOpenText,
  Camera,
  CheckCircle2,
  Clock,
  Dog as DogIcon,
  LogOut,
  Save,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Utensils,
} from "lucide-react";
import type { AttendanceModality } from "@prisma/client";
import { saveDiaryEntryAction } from "@/app/actions/diary-actions";
import {
  ATTENDANCE_MODALITY_LABELS,
  DIARY_BEHAVIOR_OPTIONS,
  MEAL_SLOT_LABELS,
  MEAL_STATUS_OPTIONS,
  STOOL_STATUS_OPTIONS,
  type MealSlotKey,
} from "@/lib/constants";
import { optimizeImageToDataUrl } from "@/lib/image-client";

export interface DiaryDogEntry {
  attendanceId: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  dogPhotoUrl: string | null;
  feedingInstructions: string | null;
  allergies: string | null;
  tutorName: string;
  modality: AttendanceModality;
  attendanceStatus: "PRESENT" | "CHECKED_OUT";
  checkOutTime: string | null;
  date: string;
  breakfastEnabled: boolean;
  lunchEnabled: boolean;
  dinnerEnabled: boolean;
  breakfastStatus: string | null;
  lunchStatus: string | null;
  dinnerStatus: string | null;
  stoolStatus: string | null;
  behaviors: string[];
  diaryNotes: string | null;
  photoOfDayUrl: string | null;
}

interface DiaryClientProps {
  entries: DiaryDogEntry[];
  branchName: string;
  todayFormatted: string;
}

type FilterTab = "all" | "pending" | "done";

function isEntryComplete(entry: DiaryDogEntry): boolean {
  const bOk = !entry.breakfastEnabled || Boolean(entry.breakfastStatus);
  const lOk = !entry.lunchEnabled || Boolean(entry.lunchStatus);
  const dOk = !entry.dinnerEnabled || Boolean(entry.dinnerStatus);
  const hasAnyMeal =
    entry.breakfastEnabled || entry.lunchEnabled || entry.dinnerEnabled;
  const stoolOk = Boolean(entry.stoolStatus);
  if (hasAnyMeal) {
    return bOk && lOk && dOk && stoolOk;
  }
  return stoolOk || entry.behaviors.length > 0;
}

export function DiaryClient({
  entries: initialEntries,
  branchName,
  todayFormatted,
}: DiaryClientProps) {
  const router = useRouter();
  const [entries, setEntries] = useState<DiaryDogEntry[]>(initialEntries);

  useEffect(() => {
    setEntries(initialEntries);
  }, [initialEntries]);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [cardFeedback, setCardFeedback] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});

  const counts = useMemo(() => {
    const done = entries.filter(isEntryComplete).length;
    const total = entries.length;
    return { total, done, pending: total - done };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((item) => {
      const complete = isEntryComplete(item);
      if (filter === "pending" && complete) return false;
      if (filter === "done" && !complete) return false;
      if (!q) return true;
      return (
        item.dogName.toLowerCase().includes(q) ||
        item.tutorName.toLowerCase().includes(q) ||
        item.dogBreed.toLowerCase().includes(q)
      );
    });
  }, [entries, filter, search]);

  async function persistEntry(nextEntry: DiaryDogEntry, showSavedToast = true) {
    setSavingId(nextEntry.attendanceId);
    const res = await saveDiaryEntryAction({
      attendanceId: nextEntry.attendanceId,
      breakfastEnabled: nextEntry.breakfastEnabled,
      lunchEnabled: nextEntry.lunchEnabled,
      dinnerEnabled: nextEntry.dinnerEnabled,
      breakfastStatus: nextEntry.breakfastStatus,
      lunchStatus: nextEntry.lunchStatus,
      dinnerStatus: nextEntry.dinnerStatus,
      stoolStatus: nextEntry.stoolStatus,
      behaviors: nextEntry.behaviors,
      diaryNotes: nextEntry.diaryNotes,
      photoOfDayUrl: nextEntry.photoOfDayUrl,
    });
    setSavingId(null);

    if (showSavedToast || !res.ok) {
      setCardFeedback((prev) => ({
        ...prev,
        [nextEntry.attendanceId]: { ok: res.ok, text: res.message },
      }));
    }
    if (res.ok) {
      router.refresh();
    }
  }

  function updateEntry(
    attendanceId: string,
    updater: (prev: DiaryDogEntry) => DiaryDogEntry,
    autoSave = false,
    showSavedToast = false
  ) {
    let updatedItem: DiaryDogEntry | null = null;
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.attendanceId !== attendanceId) return entry;
        updatedItem = updater(entry);
        return updatedItem;
      })
    );
    if (autoSave && updatedItem) {
      void persistEntry(updatedItem, showSavedToast);
    }
  }

  function handleToggleMealCheckbox(attendanceId: string, meal: MealSlotKey) {
    updateEntry(
      attendanceId,
      (prev) => {
        if (meal === "breakfast") {
          const nextEnabled = !prev.breakfastEnabled;
          return {
            ...prev,
            breakfastEnabled: nextEnabled,
            breakfastStatus: nextEnabled ? prev.breakfastStatus : null,
          };
        }
        if (meal === "lunch") {
          const nextEnabled = !prev.lunchEnabled;
          return {
            ...prev,
            lunchEnabled: nextEnabled,
            lunchStatus: nextEnabled ? prev.lunchStatus : null,
          };
        }
        const nextEnabled = !prev.dinnerEnabled;
        return {
          ...prev,
          dinnerEnabled: nextEnabled,
          dinnerStatus: nextEnabled ? prev.dinnerStatus : null,
        };
      },
      true,
      false
    );
  }

  function handleSelectMealStatus(
    attendanceId: string,
    meal: MealSlotKey,
    status: string
  ) {
    updateEntry(
      attendanceId,
      (prev) => {
        if (meal === "breakfast") {
          return { ...prev, breakfastStatus: status };
        }
        if (meal === "lunch") {
          return { ...prev, lunchStatus: status };
        }
        return { ...prev, dinnerStatus: status };
      },
      true,
      false
    );
  }

  function handleSelectStool(attendanceId: string, stool: string) {
    updateEntry(
      attendanceId,
      (prev) => ({
        ...prev,
        stoolStatus: prev.stoolStatus === stool ? null : stool,
      }),
      true,
      false
    );
  }

  function handleToggleBehavior(attendanceId: string, behavior: string) {
    updateEntry(
      attendanceId,
      (prev) => {
        const exists = prev.behaviors.includes(behavior);
        return {
          ...prev,
          behaviors: exists
            ? prev.behaviors.filter((b) => b !== behavior)
            : [...prev.behaviors, behavior],
        };
      },
      true,
      false
    );
  }

  async function handlePhotoUpload(
    attendanceId: string,
    file: File | undefined
  ) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setCardFeedback((prev) => ({
        ...prev,
        [attendanceId]: {
          ok: false,
          text: "Selecione apenas arquivos de imagem (JPG, PNG, WEBP).",
        },
      }));
      return;
    }

    try {
      const dataUrl = await optimizeImageToDataUrl(file, 1100, 0.8);
      updateEntry(
        attendanceId,
        (prev) => ({ ...prev, photoOfDayUrl: dataUrl }),
        true,
        true
      );
    } catch (err) {
      setCardFeedback((prev) => ({
        ...prev,
        [attendanceId]: {
          ok: false,
          text:
            err instanceof Error ? err.message : "Erro ao processar a foto.",
        },
      }));
    }
  }

  const presentFiltered = useMemo(
    () => filteredEntries.filter((e) => e.attendanceStatus === "PRESENT"),
    [filteredEntries]
  );
  const checkedOutFiltered = useMemo(
    () => filteredEntries.filter((e) => e.attendanceStatus === "CHECKED_OUT"),
    [filteredEntries]
  );
  const progressPct =
    counts.total > 0 ? Math.round((counts.done / counts.total) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Cabeçalho & Progresso */}
      <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
              <BookOpenText className="h-5 w-5 text-[#7C4A21]" />
              Diário do Cão
            </h2>
            <p className="mt-0.5 text-sm text-[#6D4C41]">
              {branchName} • {todayFormatted} — Registro diário limpo para os cães presentes hoje.
            </p>
          </div>

          <div className="min-w-[200px] rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-4 py-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#3E2723]">
              <span>Progresso de hoje</span>
              <span className="text-[#7C4A21]">
                {counts.done}/{counts.total} ({progressPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E6D9C8]">
              <div
                className="h-full rounded-full bg-[#7C4A21] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Pills de Filtro + Busca */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE6DA] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  key: "all" as const,
                  label: `Todos Presentes (${counts.total})`,
                },
                {
                  key: "pending" as const,
                  label: `Pendentes de Preenchimento (${counts.pending})`,
                },
                {
                  key: "done" as const,
                  label: `Diário Preenchido (${counts.done})`,
                },
              ] as const
            ).map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setFilter(pill.key)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  filter === pill.key
                    ? "bg-[#7C4A21] text-white shadow-xs"
                    : "border border-[#DFD2C0] bg-[#FAF6F0] text-[#3E2723] hover:bg-[#EFE6DA]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8D6E63]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cão ou tutor..."
              className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 py-1.5 pl-8 pr-3 text-xs text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Lista de Cães */}
      {entries.length === 0 ? (
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-10 text-center">
          <DogIcon className="mx-auto h-10 w-10 text-[#8D6E63]" />
          <h3 className="mt-3 text-base font-semibold text-[#3E2723]">
            Nenhum cão presente no momento
          </h3>
          <p className="mt-1 text-sm text-[#6D4C41]">
            Faça o check-in dos cães na recepção para preencher o Diário do Cão.
          </p>
          <Link
            href="/dashboard/checkin"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
          >
            Ir para Check-in
          </Link>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 text-center text-sm text-[#6D4C41]">
          Nenhum cão encontrado neste filtro.
        </div>
      ) : (
        <div className="space-y-8">
          {presentFiltered.length > 0 ? (
            <div className="grid gap-5">
              {presentFiltered.map((entry) => renderEntryCard(entry))}
            </div>
          ) : null}

          {checkedOutFiltered.length > 0 ? (
            <section className="space-y-4 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0]/80 p-5">
              <div>
                <h3 className="flex items-center gap-2 text-base font-semibold text-[#3E2723]">
                  <LogOut className="h-4 w-4 text-[#7C4A21]" />
                  Já saíram hoje — Registro Posterior ({checkedOutFiltered.length})
                </h3>
                <p className="mt-0.5 text-xs italic text-[#6D4C41]">
                  Disponível para completar ou ajustar o Diário do Cão após o check-out.
                </p>
              </div>
              <div className="grid gap-5">
                {checkedOutFiltered.map((entry) => renderEntryCard(entry))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );

  function renderEntryCard(entry: DiaryDogEntry) {
    const complete = isEntryComplete(entry);
            const activeMeals: {
              key: MealSlotKey;
              label: string;
              status: string | null;
            }[] = [];
            if (entry.breakfastEnabled) {
              activeMeals.push({
                key: "breakfast",
                label: MEAL_SLOT_LABELS.breakfast,
                status: entry.breakfastStatus,
              });
            }
            if (entry.lunchEnabled) {
              activeMeals.push({
                key: "lunch",
                label: MEAL_SLOT_LABELS.lunch,
                status: entry.lunchStatus,
              });
            }
            if (entry.dinnerEnabled) {
              activeMeals.push({
                key: "dinner",
                label: MEAL_SLOT_LABELS.dinner,
                status: entry.dinnerStatus,
              });
            }

            const feedback = cardFeedback[entry.attendanceId];
            const isSaving = savingId === entry.attendanceId;

            return (
              <div
                key={entry.attendanceId}
                className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs space-y-4"
              >
                {/* Topo do Card: Foto, Nome, Tutor, Modalidade e Badge Pendente/Preenchido */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    {entry.dogPhotoUrl ? (
                      <Image
                        src={entry.dogPhotoUrl}
                        alt={entry.dogName}
                        width={56}
                        height={56}
                        unoptimized
                        className="h-14 w-14 shrink-0 rounded-full border border-[#E6D9C8] object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#E6D9C8] bg-[#FAF6F0] text-[#7C4A21]">
                        <DogIcon className="h-6 w-6" />
                      </div>
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-[#3E2723]">
                          {entry.dogName}
                        </h3>
                        {entry.modality === "HOTEL" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            <BedDouble className="h-3 w-3" />
                            HOTEL
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <Sun className="h-3 w-3" />
                            {ATTENDANCE_MODALITY_LABELS[entry.modality] ??
                              entry.modality}
                          </span>
                        )}
                        {entry.attendanceStatus === "CHECKED_OUT" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D4C41]">
                            <LogOut className="h-3 w-3 text-[#7C4A21]" />
                            Saiu às {entry.checkOutTime || "--:--"}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#6D4C41]">
                        {entry.dogBreed} • Tutor:{" "}
                        <strong className="text-[#3E2723]">
                          {entry.tutorName || "Não informado"}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {complete ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Preenchido
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                        <Clock className="h-3.5 w-3.5" />
                        Pendente
                      </span>
                    )}
                  </div>
                </div>

                {/* Linha Compacta de Refeições de Hoje (Caixas de Seleção sem N/A) */}
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] px-3.5 py-2.5 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#3E2723]">
                    <Utensils className="h-3.5 w-3.5 text-[#7C4A21]" />
                    Refeições de hoje:
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#3E2723]">
                    <input
                      type="checkbox"
                      checked={entry.breakfastEnabled}
                      onChange={() =>
                        handleToggleMealCheckbox(
                          entry.attendanceId,
                          "breakfast"
                        )
                      }
                      className="h-4 w-4 accent-[#7C4A21]"
                    />
                    Café da Manhã
                  </label>
                  <span className="text-[#C7B59F]">•</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#3E2723]">
                    <input
                      type="checkbox"
                      checked={entry.lunchEnabled}
                      onChange={() =>
                        handleToggleMealCheckbox(entry.attendanceId, "lunch")
                      }
                      className="h-4 w-4 accent-[#7C4A21]"
                    />
                    Almoço
                  </label>
                  <span className="text-[#C7B59F]">•</span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#3E2723]">
                    <input
                      type="checkbox"
                      checked={entry.dinnerEnabled}
                      onChange={() =>
                        handleToggleMealCheckbox(entry.attendanceId, "dinner")
                      }
                      className="h-4 w-4 accent-[#7C4A21]"
                    />
                    Jantar
                  </label>
                </div>

                {entry.feedingInstructions || entry.allergies ? (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {entry.allergies ? (
                      <span className="rounded-lg bg-[#FDF3F2] px-2.5 py-1 font-medium text-[#8E2A20]">
                        Alergias: {entry.allergies}
                      </span>
                    ) : null}
                    {entry.feedingInstructions ? (
                      <span className="rounded-lg bg-[#FAF6F0] px-2.5 py-1 text-[#5D4037]">
                        Alimentação: {entry.feedingInstructions}
                      </span>
                    ) : null}
                  </div>
                ) : null}

                {/* Renderização Condicional Limpa: Apenas blocos das refeições marcadas */}
                {activeMeals.length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {activeMeals.map((meal) => (
                      <div
                        key={meal.key}
                        className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/50 p-3"
                      >
                        <p className="mb-2 text-xs font-semibold text-[#3E2723]">
                          {meal.label}
                        </p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {MEAL_STATUS_OPTIONS.map((opt) => {
                            const selected = meal.status === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() =>
                                  handleSelectMealStatus(
                                    entry.attendanceId,
                                    meal.key,
                                    opt.value
                                  )
                                }
                                className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                                  selected
                                    ? opt.value === "COMEU_TUDO"
                                      ? "border-emerald-600 bg-emerald-600 text-white"
                                      : opt.value === "METADE"
                                        ? "border-amber-600 bg-amber-500 text-white"
                                        : "border-red-600 bg-red-600 text-white"
                                    : "border-[#DFD2C0] bg-white text-[#3E2723] hover:bg-[#FAF6F0]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic text-[#8D6E63]">
                    Nenhuma refeição ativa marcada para este cão hoje.
                  </p>
                )}

                {/* Status das Fezes */}
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
                    Status das Fezes
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {STOOL_STATUS_OPTIONS.map((opt) => {
                      const selected = entry.stoolStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            handleSelectStool(entry.attendanceId, opt.value)
                          }
                          className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            selected
                              ? "border-[#7C4A21] bg-[#7C4A21] text-white"
                              : "border-[#DFD2C0] bg-white text-[#3E2723] hover:bg-[#FAF6F0]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Comportamento do Dia (Múltipla Escolha) */}
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
                    <Sparkles className="h-3.5 w-3.5 text-[#7C4A21]" />
                    Comportamento do Dia
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {DIARY_BEHAVIOR_OPTIONS.map((behavior) => {
                      const active = entry.behaviors.includes(behavior);
                      return (
                        <button
                          key={behavior}
                          type="button"
                          onClick={() =>
                            handleToggleBehavior(entry.attendanceId, behavior)
                          }
                          className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition ${
                            active
                              ? "border-[#7C4A21] bg-[#7C4A21] text-white"
                              : "border-[#DFD2C0] bg-[#FAF6F0] text-[#3E2723] hover:bg-[#EFE6DA]"
                          }`}
                        >
                          {behavior}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Observação + Foto do Dia */}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
                      Observação para o Tutor
                    </label>
                    <textarea
                      rows={3}
                      value={entry.diaryNotes ?? ""}
                      onChange={(e) =>
                        updateEntry(
                          entry.attendanceId,
                          (prev) => ({ ...prev, diaryNotes: e.target.value }),
                          false
                        )
                      }
                      placeholder="Conte como foi o dia do cão, brincadeiras, descanso ou recados..."
                      className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/50 px-3 py-2 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6D4C41]">
                      Foto do Dia
                    </label>
                    {entry.photoOfDayUrl ? (
                      <div className="relative overflow-hidden rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={entry.photoOfDayUrl}
                          alt={`Foto do dia de ${entry.dogName}`}
                          className="mx-auto h-28 w-auto rounded-lg object-contain"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateEntry(
                              entry.attendanceId,
                              (prev) => ({ ...prev, photoOfDayUrl: null }),
                              true,
                              false
                            )
                          }
                          aria-label="Remover foto do dia"
                          className="absolute right-2 top-2 cursor-pointer rounded-lg bg-white/90 p-1.5 text-[#8E2A20] shadow-xs hover:bg-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex h-[90px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#C7B59F] bg-[#FAF6F0]/60 px-3 text-center text-xs font-medium text-[#6D4C41] transition hover:border-[#7C4A21] hover:bg-[#FAF6F0]">
                        <Camera className="h-5 w-5 text-[#7C4A21]" />
                        <span>Enviar foto do dia</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            void handlePhotoUpload(entry.attendanceId, file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>

                {/* Rodapé de Salvamento do Card */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE6DA] pt-3">
                  <div className="text-xs">
                    {feedback ? (
                      <span
                        className={
                          feedback.ok
                            ? "font-medium text-emerald-700"
                            : "font-medium text-[#8E2A20]"
                        }
                      >
                        {feedback.text}
                      </span>
                    ) : (
                      <span className="text-[#8D6E63]">
                        Refeições, fezes e comportamentos salvam ao clicar; use o botão ao lado após editar observações.
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void persistEntry(entry, true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {isSaving ? "Salvando..." : "Salvar Diário"}
                  </button>
                </div>
              </div>
            );
  }
}
