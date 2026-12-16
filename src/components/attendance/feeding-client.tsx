"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  CheckCircle2,
  Clock,
  Dog as DogIcon,
  LogOut,
  ShieldAlert,
  Sun,
  Utensils,
} from "lucide-react";
import type { AttendanceModality } from "@prisma/client";
import { updateMealStatusAction } from "@/app/actions/diary-actions";
import {
  ATTENDANCE_MODALITY_LABELS,
  MEAL_SLOT_LABELS,
  type MealSlotKey,
} from "@/lib/constants";

export interface FeedingDogItem {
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
  breakfastEnabled: boolean;
  lunchEnabled: boolean;
  dinnerEnabled: boolean;
  breakfastStatus: string | null;
  lunchStatus: string | null;
  dinnerStatus: string | null;
}

interface FeedingClientProps {
  dogs: FeedingDogItem[];
  branchName: string;
  mealTimes: {
    breakfast: string;
    lunch: string;
    dinner: string;
  };
  initialMeal: MealSlotKey;
}

const MEAL_BUTTONS = [
  { value: "COMEU_TUDO" as const, label: "Comeu Tudo" },
  { value: "METADE" as const, label: "Metade" },
  { value: "RECUSOU" as const, label: "Recusou" },
];

export function FeedingClient({
  dogs: initialDogs,
  branchName,
  mealTimes,
  initialMeal,
}: FeedingClientProps) {
  const router = useRouter();
  const [dogs, setDogs] = useState<FeedingDogItem[]>(initialDogs);
  const [activeMeal, setActiveMeal] = useState<MealSlotKey>(initialMeal);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDogs(initialDogs);
  }, [initialDogs]);

  useEffect(() => {
    setActiveMeal(initialMeal);
  }, [initialMeal]);

  function getMealEnabled(dog: FeedingDogItem, meal: MealSlotKey): boolean {
    if (meal === "breakfast") return dog.breakfastEnabled;
    if (meal === "lunch") return dog.lunchEnabled;
    return dog.dinnerEnabled;
  }

  function getMealStatus(
    dog: FeedingDogItem,
    meal: MealSlotKey
  ): string | null {
    if (meal === "breakfast") return dog.breakfastStatus;
    if (meal === "lunch") return dog.lunchStatus;
    return dog.dinnerStatus;
  }

  const tabs: {
    key: MealSlotKey;
    label: string;
    time: string;
    presentTotal: number;
    presentPending: number;
    checkedOutPending: number;
  }[] = (["breakfast", "lunch", "dinner"] as const).map((key) => {
    const eligible = dogs.filter((d) => getMealEnabled(d, key));
    const presentEligible = eligible.filter(
      (d) => d.attendanceStatus === "PRESENT"
    );
    const checkedOutEligible = eligible.filter(
      (d) => d.attendanceStatus === "CHECKED_OUT"
    );
    return {
      key,
      label: MEAL_SLOT_LABELS[key],
      time: mealTimes[key],
      presentTotal: presentEligible.length,
      presentPending: presentEligible.filter((d) => !getMealStatus(d, key))
        .length,
      checkedOutPending: checkedOutEligible.filter(
        (d) => !getMealStatus(d, key)
      ).length,
    };
  });

  const activeDogs = dogs.filter((d) => getMealEnabled(d, activeMeal));
  const presentDogs = activeDogs.filter(
    (d) => d.attendanceStatus === "PRESENT"
  );
  const checkedOutDogs = activeDogs.filter(
    (d) => d.attendanceStatus === "CHECKED_OUT"
  );

  async function handleMarkMeal(
    attendanceId: string,
    status: "COMEU_TUDO" | "METADE" | "RECUSOU"
  ) {
    setErrorMsg(null);
    const key = `${attendanceId}-${activeMeal}`;
    setSavingKey(key);

    // Otimista
    setDogs((prev) =>
      prev.map((d) => {
        if (d.attendanceId !== attendanceId) return d;
        if (activeMeal === "breakfast") return { ...d, breakfastStatus: status };
        if (activeMeal === "lunch") return { ...d, lunchStatus: status };
        return { ...d, dinnerStatus: status };
      })
    );

    const res = await updateMealStatusAction({
      attendanceId,
      meal: activeMeal,
      status,
    });
    setSavingKey(null);

    if (!res.ok) {
      setErrorMsg(res.message);
      router.refresh();
      return;
    }

    window.dispatchEvent(new Event("petflow-alerts-refresh"));
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
              <Utensils className="h-5 w-5 text-[#7C4A21]" />
              Alimentação
            </h2>
            <p className="mt-0.5 text-sm text-[#6D4C41]">
              {branchName} — Controle rápido de refeições sincronizado com o Diário do Cão.
            </p>
          </div>
        </div>

        {/* 3 Sub-abas com horários da filial */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
          {tabs.map((tab) => {
            const isSelected = activeMeal === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveMeal(tab.key)}
                className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                  isSelected
                    ? "border-[#7C4A21] bg-[#7C4A21] text-white shadow-xs"
                    : "border-[#DFD2C0] bg-[#FAF6F0] text-[#3E2723] hover:bg-[#EFE6DA]"
                }`}
              >
                <div>
                  <p className="text-sm font-semibold">
                    {tab.label} ({tab.time})
                  </p>
                  <p
                    className={`mt-0.5 text-xs ${
                      isSelected ? "text-[#F3D5B5]" : "text-[#6D4C41]"
                    }`}
                  >
                    {tab.presentTotal === 0
                      ? tab.checkedOutPending > 0
                        ? `Nenhum presente • + ${tab.checkedOutPending} pós-saída`
                        : "Nenhum cão presente"
                      : tab.presentPending > 0
                        ? `${tab.presentPending} de ${tab.presentTotal} pendente(s)${
                            tab.checkedOutPending > 0
                              ? ` • + ${tab.checkedOutPending} pós-saída`
                              : ""
                          }`
                        : `${tab.presentTotal} concluído(s)${
                            tab.checkedOutPending > 0
                              ? ` • + ${tab.checkedOutPending} pós-saída`
                              : ""
                          }`}
                  </p>
                </div>

                {tab.presentTotal > 0 && tab.presentPending === 0 ? (
                  <CheckCircle2
                    className={`h-5 w-5 shrink-0 ${
                      isSelected ? "text-white" : "text-emerald-700"
                    }`}
                  />
                ) : tab.presentPending > 0 ? (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      isSelected
                        ? "bg-white text-[#7C4A21]"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {tab.presentPending}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-xl border border-[#E5B8B2] bg-[#FDF3F2] px-4 py-3 text-sm text-[#8E2A20]">
          {errorMsg}
        </div>
      ) : null}

      {activeDogs.length === 0 ? (
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-10 text-center">
          <Utensils className="mx-auto h-10 w-10 text-[#8D6E63]" />
          <h3 className="mt-3 text-base font-semibold text-[#3E2723]">
            Nenhum cão habilitado para {MEAL_SLOT_LABELS[activeMeal]} hoje
          </h3>
          <p className="mt-1 text-sm text-[#6D4C41]">
            Apenas cães presentes ou com check-out hoje com esta refeição marcada aparecem nesta aba.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {presentDogs.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {presentDogs.map((dog) => renderDogCard(dog))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 text-center text-sm text-[#6D4C41]">
              Nenhum cão presente no momento para {MEAL_SLOT_LABELS[activeMeal]}.
            </div>
          )}

          {checkedOutDogs.length > 0 ? (
            <section className="space-y-4 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0]/80 p-5">
              <div>
                <h3 className="flex items-center gap-2 text-base font-semibold text-[#3E2723]">
                  <LogOut className="h-4 w-4 text-[#7C4A21]" />
                  Já fizeram Check-out hoje — Registro Posterior ({checkedOutDogs.length})
                </h3>
                <p className="mt-0.5 text-xs italic text-[#6D4C41]">
                  Disponível somente para registro no histórico e Diário do Cão caso a refeição não tenha sido lançada antes da saída.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {checkedOutDogs.map((dog) => renderDogCard(dog))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );

  function renderDogCard(dog: FeedingDogItem) {
    const currentStatus = getMealStatus(dog, activeMeal);
    const isSaving = savingKey === `${dog.attendanceId}-${activeMeal}`;
    const isCheckedOut = dog.attendanceStatus === "CHECKED_OUT";

    return (
      <div
        key={dog.attendanceId}
        className={`rounded-2xl border p-5 shadow-xs transition ${
          currentStatus
            ? "border-[#CFE2C8] bg-[#FFFFFF]"
            : "border-[#E6D9C8] bg-[#FFFFFF]"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {dog.dogPhotoUrl ? (
              <Image
                src={dog.dogPhotoUrl}
                alt={dog.dogName}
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
                  {dog.dogName}
                </h3>
                {dog.modality === "HOTEL" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    <BedDouble className="h-3 w-3" />
                    HOTEL
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <Sun className="h-3 w-3" />
                    {ATTENDANCE_MODALITY_LABELS[dog.modality] ?? dog.modality}
                  </span>
                )}
                {isCheckedOut ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D4C41]">
                    <LogOut className="h-3 w-3 text-[#7C4A21]" />
                    Saiu às {dog.checkOutTime || "--:--"}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-[#6D4C41]">
                {dog.dogBreed} • Tutor: {dog.tutorName || "—"}
              </p>
            </div>
          </div>

          {currentStatus ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {MEAL_BUTTONS.find((b) => b.value === currentStatus)?.label ??
                "Registrado"}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
              <Clock className="h-3.5 w-3.5" />
              Pendente
            </span>
          )}
        </div>

        {dog.allergies ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FDF3F2] px-3 py-2 text-xs font-semibold text-[#8E2A20]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Alergias: {dog.allergies}
          </div>
        ) : null}

        <div className="mt-3 rounded-xl bg-[#FAF6F0] px-3.5 py-2.5 text-xs text-[#3E2723]">
          <span className="font-semibold text-[#7C4A21]">
            Instruções de alimentação:
          </span>{" "}
          {dog.feedingInstructions || "Ração padrão conforme ficha."}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {MEAL_BUTTONS.map((btn) => {
            const active = currentStatus === btn.value;
            return (
              <button
                key={btn.value}
                type="button"
                disabled={isSaving}
                onClick={() => void handleMarkMeal(dog.attendanceId, btn.value)}
                className={`cursor-pointer rounded-xl border px-3 py-3 text-sm font-semibold transition disabled:opacity-60 ${
                  active
                    ? btn.value === "COMEU_TUDO"
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                      : btn.value === "METADE"
                        ? "border-amber-600 bg-amber-500 text-white shadow-xs"
                        : "border-red-600 bg-red-600 text-white shadow-xs"
                    : "border-[#DFD2C0] bg-white text-[#3E2723] hover:bg-[#FAF6F0]"
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }
}
