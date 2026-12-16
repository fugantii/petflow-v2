"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Dog as DogIcon,
  Edit3,
  FilePlus2,
  Plus,
  Search,
  ShieldAlert,
  Stethoscope,
  Syringe,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import type { DogSize } from "@prisma/client";
import { generateContractAction } from "@/app/actions/contract-actions";
import {
  addVaccineRecordAction,
  deleteVaccineRecordAction,
  saveDogAction,
  toggleVaccineVetVerificationAction,
} from "@/app/actions/dog-actions";
import {
  DOG_SIZE_LABELS,
  DOG_SIZE_OPTIONS,
  WEEKDAY_OPTIONS,
} from "@/lib/constants";

export interface DogTutorOption {
  id: string;
  name: string;
  email: string;
  isStaffOrPartnerBenefit: boolean;
}

export interface DogVaccineItem {
  id: string;
  name: string;
  appliedAt: string;
  expiresAt: string;
  proofUrl: string | null;
  verifiedByVet: boolean;
}

export interface DogListItem {
  id: string;
  name: string;
  breed: string;
  size: DogSize;
  photoUrl: string | null;
  allergies: string | null;
  feedingInstructions: string | null;
  hasBreakfast: boolean;
  hasLunch: boolean;
  hasDinner: boolean;
  fixedWeekdays: number[];
  isActive: boolean;
  hasSignedContract?: boolean;
  tutors: { id: string; name: string; isPrimary: boolean }[];
  vaccines: DogVaccineItem[];
}

interface DogsClientProps {
  dogs: DogListItem[];
  tutorOptions: DogTutorOption[];
  canVerifyVet: boolean;
  canManageContracts?: boolean;
  canEditDogs?: boolean;
}

export function DogsClient({
  dogs,
  tutorOptions,
  canVerifyVet,
  canManageContracts = false,
  canEditDogs = true,
}: DogsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [addendumOffer, setAddendumOffer] = useState<{
    tutorId: string;
    tutorName: string;
    dogName: string;
  } | null>(null);

  // Modal Cão
  const [dogModalOpen, setDogModalOpen] = useState(false);
  const [editingDogId, setEditingDogId] = useState<string | undefined>();
  const [name, setName] = useState("");
  const [breed, setBreed] = useState("");
  const [size, setSize] = useState<DogSize>("MEDIUM");
  const [photoUrl, setPhotoUrl] = useState("");
  const [allergies, setAllergies] = useState("");
  const [fixedWeekdays, setFixedWeekdays] = useState<number[]>([]);
  const [hasBreakfast, setHasBreakfast] = useState(false);
  const [hasLunch, setHasLunch] = useState(true);
  const [hasDinner, setHasDinner] = useState(false);
  const [feedingInstructions, setFeedingInstructions] = useState("");
  const [selectedTutorIds, setSelectedTutorIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);

  // Modal Carteira de Vacinas
  const [vaccineDogId, setVaccineDogId] = useState<string | null>(null);
  const activeVaccineDog = dogs.find((d) => d.id === vaccineDogId) ?? null;

  const [vaccineName, setVaccineName] = useState("");
  const [appliedAt, setAppliedAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [verifiedByVet, setVerifiedByVet] = useState(false);

  function openNewDogModal() {
    setEditingDogId(undefined);
    setName("");
    setBreed("");
    setSize("MEDIUM");
    setPhotoUrl("");
    setAllergies("");
    setFixedWeekdays([]);
    setHasBreakfast(false);
    setHasLunch(true);
    setHasDinner(false);
    setFeedingInstructions("");
    setSelectedTutorIds(tutorOptions[0] ? [tutorOptions[0].id] : []);
    setIsActive(true);
    setDogModalOpen(true);
  }

  function openEditDogModal(dog: DogListItem) {
    setEditingDogId(dog.id);
    setName(dog.name);
    setBreed(dog.breed);
    setSize(dog.size);
    setPhotoUrl(dog.photoUrl ?? "");
    setAllergies(dog.allergies ?? "");
    setFixedWeekdays(dog.fixedWeekdays);
    setHasBreakfast(dog.hasBreakfast);
    setHasLunch(dog.hasLunch);
    setHasDinner(dog.hasDinner);
    setFeedingInstructions(dog.feedingInstructions ?? "");
    setSelectedTutorIds(dog.tutors.map((t) => t.id));
    setIsActive(dog.isActive);
    setDogModalOpen(true);
  }

  function toggleWeekday(day: number) {
    setFixedWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }

  function toggleTutor(tutorId: string) {
    setSelectedTutorIds((prev) =>
      prev.includes(tutorId)
        ? prev.filter((id) => id !== tutorId)
        : [...prev, tutorId]
    );
  }

  function handleSaveDog(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await saveDogAction({
        id: editingDogId,
        name,
        breed,
        size,
        photoUrl,
        allergies,
        fixedWeekdays,
        hasBreakfast,
        hasLunch,
        hasDinner,
        feedingInstructions,
        tutorIds: selectedTutorIds,
        isActive,
      });

      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setDogModalOpen(false);
        setAddendumOffer(res.addendumOffer ?? null);
        router.refresh();
      }
    });
  }

  function handleGenerateAddendum(tutorId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await generateContractAction({
        tutorId,
        type: "ADDENDUM",
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setAddendumOffer(null);
        router.refresh();
      }
    });
  }

  function openVaccineModal(dog: DogListItem) {
    setVaccineDogId(dog.id);
    setVaccineName("");
    setAppliedAt(new Date().toISOString().slice(0, 10));
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    setExpiresAt(nextYear.toISOString().slice(0, 10));
    setProofUrl("");
    setVerifiedByVet(canVerifyVet);
  }

  function handleAddVaccine(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVaccineDog) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await addVaccineRecordAction({
        dogId: activeVaccineDog.id,
        name: vaccineName,
        appliedAt,
        expiresAt,
        proofUrl,
        verifiedByVet,
      });

      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setVaccineName("");
        setProofUrl("");
        router.refresh();
      }
    });
  }

  function handleToggleVetVerification(vaccine: DogVaccineItem) {
    startTransition(async () => {
      const res = await toggleVaccineVetVerificationAction(
        vaccine.id,
        !vaccine.verifiedByVet
      );
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      router.refresh();
    });
  }

  function handleDeleteVaccine(vaccineId: string) {
    startTransition(async () => {
      const res = await deleteVaccineRecordAction(vaccineId);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      router.refresh();
    });
  }

  const query = search.trim().toLowerCase();
  const filteredDogs = dogs.filter((d) => {
    if (!query) return true;
    return (
      d.name.toLowerCase().includes(query) ||
      d.breed.toLowerCase().includes(query) ||
      d.tutors.some((t) => t.name.toLowerCase().includes(query))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
            <DogIcon className="h-5 w-5 text-[#7C4A21]" />
            Cães & Carteira de Vacinas
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Cadastro completo com múltiplos tutores, dias fixos, rotina de refeições e conferência veterinária.
          </p>
        </div>

        {canEditDogs ? (
          <button
            type="button"
            onClick={openNewDogModal}
            disabled={tutorOptions.length === 0}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Novo Cão
          </button>
        ) : null}
      </div>

      {tutorOptions.length === 0 ? (
        <div className="rounded-xl border border-[#E6D9C8] bg-[#FFF8E6] px-4 py-3 text-sm text-[#8A5A00]">
          Cadastre pelo menos um tutor em <strong>Tutores</strong> antes de cadastrar um cão.
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-[#CFE2C8] bg-[#F3F9F0] text-[#2B5924]"
              : "border-[#E5B8B2] bg-[#FDF3F2] text-[#8E2A20]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {addendumOffer ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#7C4A21] bg-[#FFFDF9] p-4 shadow-xs">
          <div>
            <p className="text-sm font-bold text-[#3E2723]">
              Frequência de {addendumOffer.dogName} alterada!
            </p>
            <p className="text-xs text-[#6D4C41]">
              {addendumOffer.tutorName} já possui um contrato assinado nesta filial. Deseja gerar o aditivo com os novos dias fixos e valor atualizado?
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleGenerateAddendum(addendumOffer.tutorId)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
            >
              <FilePlus2 className="h-4 w-4" />
              Gerar Aditivo Contratual
            </button>
            <button
              type="button"
              onClick={() => setAddendumOffer(null)}
              className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-medium text-[#6D4C41]"
            >
              Agora não
            </button>
          </div>
        </div>
      ) : null}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome do cão, raça ou tutor..."
          className="w-full rounded-xl border border-[#DFD2C0] bg-[#FFFFFF] py-2.5 pl-10 pr-4 text-sm text-[#3E2723] placeholder:text-[#A1887F] focus:border-[#7C4A21] focus:outline-none"
        />
      </div>

      {filteredDogs.length === 0 ? (
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-8 text-center text-sm text-[#6D4C41]">
          Nenhum cão encontrado nesta filial.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredDogs.map((dog) => {
            const meals = [
              dog.hasBreakfast ? "Café" : null,
              dog.hasLunch ? "Almoço" : null,
              dog.hasDinner ? "Jantar" : null,
            ].filter(Boolean);

            const weekdayText = dog.fixedWeekdays
              .map(
                (day) =>
                  WEEKDAY_OPTIONS.find((w) => w.value === day)?.short ?? String(day)
              )
              .join(", ");

            const verifiedCount = dog.vaccines.filter((v) => v.verifiedByVet).length;

            return (
              <div
                key={dog.id}
                className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5">
                    {dog.photoUrl ? (
                      <Image
                        src={dog.photoUrl}
                        alt={dog.name}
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
                        <h3 className="text-base font-semibold text-[#3E2723]">
                          {dog.name}
                        </h3>
                        <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-medium text-[#7C4A21]">
                          {DOG_SIZE_LABELS[dog.size] ?? dog.size}
                        </span>
                        {!dog.isActive ? (
                          <span className="rounded-full bg-[#FDF3F2] px-2 py-0.5 text-xs font-semibold text-[#8E2A20]">
                            Inativo
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#6D4C41]">{dog.breed}</p>
                      <p className="mt-1 text-xs text-[#6D4C41]">
                        <strong>Tutores:</strong>{" "}
                        {dog.tutors.map((t) => t.name).join(", ") || "Sem tutor"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {canManageContracts &&
                    dog.hasSignedContract &&
                    dog.tutors[0] ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleGenerateAddendum(dog.tutors[0].id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#7C4A21]/40 bg-[#FFFDF9] px-2.5 py-1.5 text-xs font-semibold text-[#7C4A21] hover:bg-[#FAF6F0] disabled:opacity-50"
                      >
                        <FilePlus2 className="h-3.5 w-3.5" />
                        Aditivo
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => openVaccineModal(dog)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-medium text-[#3E2723] hover:bg-[#EFE6DA]"
                    >
                      <Syringe className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Vacinas ({dog.vaccines.length})
                    </button>
                    {canEditDogs ? (
                      <button
                        type="button"
                        onClick={() => openEditDogModal(dog)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3E2723] hover:bg-[#FAF6F0]"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-[#7C4A21]" />
                        Editar
                      </button>
                    ) : null}
                  </div>
                </div>

                {dog.allergies ? (
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FDF3F2] px-3 py-1.5 text-xs font-medium text-[#8E2A20]">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    Alergia: {dog.allergies}
                  </div>
                ) : null}

                <div className="mt-3 space-y-1.5 rounded-xl bg-[#FAF6F0] p-3 text-xs text-[#6D4C41]">
                  <p>
                    <strong className="text-[#3E2723]">Dias fixos:</strong>{" "}
                    {weekdayText || "Avulso / Sem dias fixos"}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Utensils className="h-3.5 w-3.5 text-[#7C4A21]" />
                    <strong className="text-[#3E2723]">Refeições:</strong>{" "}
                    {meals.length > 0 ? meals.join(" • ") : "Nenhuma marcada"}
                  </p>
                  {dog.feedingInstructions ? (
                    <p className="text-[#6D4C41]">{dog.feedingInstructions}</p>
                  ) : null}
                  <p className="flex items-center gap-1.5">
                    <Stethoscope className="h-3.5 w-3.5 text-[#7C4A21]" />
                    <strong className="text-[#3E2723]">Vacinas:</strong>{" "}
                    {dog.vaccines.length === 0
                      ? "Nenhuma lançada"
                      : `${dog.vaccines.length} registradas (${verifiedCount} conferidas por Vet)`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL CADASTRO / EDIÇÃO DE CÃO */}
      {dogModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <h3 className="text-lg font-semibold text-[#3E2723]">
                {editingDogId ? "Editar Cão" : "Novo Cão"}
              </h3>
              <button
                type="button"
                onClick={() => setDogModalOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDog} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Nome do cão *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Pipoca"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Raça *
                  </label>
                  <input
                    required
                    value={breed}
                    onChange={(e) => setBreed(e.target.value)}
                    placeholder="Ex: Spitz Alemão"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Porte *
                  </label>
                  <select
                    value={size}
                    onChange={(e) => setSize(e.target.value as DogSize)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    {DOG_SIZE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    URL da Foto (avatar circular)
                  </label>
                  <input
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Alergias / Restrições
                  </label>
                  <input
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="Ex: Frango, dipirona"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              {/* Tutores vinculados */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Tutores Vinculados (selecione 1 ou mais) *
                </label>
                <div className="grid max-h-40 gap-2 overflow-y-auto rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/50 p-3 sm:grid-cols-2">
                  {tutorOptions.map((tutor) => (
                    <label
                      key={tutor.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E6D9C8] bg-white px-3 py-2 text-xs font-medium text-[#3E2723]"
                    >
                      <input
                        type="checkbox"
                        checked={selectedTutorIds.includes(tutor.id)}
                        onChange={() => toggleTutor(tutor.id)}
                        className="accent-[#7C4A21]"
                      />
                      <span className="truncate">
                        {tutor.name}
                        {tutor.isStaffOrPartnerBenefit ? " (Equipe)" : ""}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Dias fixos da semana */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Dias Fixos da Semana (Seg a Sáb)
                </label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAY_OPTIONS.map((day) => (
                    <label
                      key={day.value}
                      className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/70 px-3 py-2 text-xs font-semibold text-[#3E2723]"
                    >
                      <input
                        type="checkbox"
                        checked={fixedWeekdays.includes(day.value)}
                        onChange={() => toggleWeekday(day.value)}
                        className="accent-[#7C4A21]"
                      />
                      {day.short}
                    </label>
                  ))}
                </div>
              </div>

              {/* Rotina de Refeições do Cão */}
              <div className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] p-4">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-[#7C4A21]">
                  <Utensils className="h-4 w-4" />
                  Rotina de Refeições do Cão
                </h4>
                <div className="flex flex-wrap gap-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-sm font-medium text-[#3E2723]">
                    <input
                      type="checkbox"
                      checked={hasBreakfast}
                      onChange={(e) => setHasBreakfast(e.target.checked)}
                      className="accent-[#7C4A21]"
                    />
                    Café da Manhã
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-sm font-medium text-[#3E2723]">
                    <input
                      type="checkbox"
                      checked={hasLunch}
                      onChange={(e) => setHasLunch(e.target.checked)}
                      className="accent-[#7C4A21]"
                    />
                    Almoço
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-sm font-medium text-[#3E2723]">
                    <input
                      type="checkbox"
                      checked={hasDinner}
                      onChange={(e) => setHasDinner(e.target.checked)}
                      className="accent-[#7C4A21]"
                    />
                    Jantar
                  </label>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Instruções de Alimentação
                  </label>
                  <textarea
                    rows={2}
                    value={feedingInstructions}
                    onChange={(e) => setFeedingInstructions(e.target.value)}
                    placeholder="Ex: 120g de ração de salmão, umedecer com água morna."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-[#3E2723]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#7C4A21]"
                />
                Cadastro ativo na creche
              </label>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setDogModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending || selectedTutorIds.length === 0}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Salvar Cão"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL CARTEIRA DE VACINAS */}
      {activeVaccineDog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <div>
                <h3 className="flex items-center gap-2 text-lg font-semibold text-[#3E2723]">
                  <Syringe className="h-5 w-5 text-[#7C4A21]" />
                  Carteira de Vacinas — {activeVaccineDog.name}
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  Registre aplicações, validade e conferência veterinária.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVaccineDogId(null)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleAddVaccine}
              className="mb-5 space-y-3 rounded-2xl border border-[#EFE6DA] bg-[#FAF6F0] p-4"
            >
              <p className="text-xs font-semibold uppercase text-[#7C4A21]">
                Adicionar Nova Vacina
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                    Vacina *
                  </label>
                  <input
                    required
                    value={vaccineName}
                    onChange={(e) => setVaccineName(e.target.value)}
                    placeholder="V10, Antirrábica..."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                    Aplicação *
                  </label>
                  <input
                    type="date"
                    required
                    value={appliedAt}
                    onChange={(e) => setAppliedAt(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                    Validade *
                  </label>
                  <input
                    type="date"
                    required
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#6D4C41]">
                    Link do comprovante (opcional)
                  </label>
                  <input
                    value={proofUrl}
                    onChange={(e) => setProofUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                {canVerifyVet ? (
                  <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-semibold text-[#1E6B52]">
                    <input
                      type="checkbox"
                      checked={verifiedByVet}
                      onChange={(e) => setVerifiedByVet(e.target.checked)}
                      className="accent-[#1E6B52]"
                    />
                    Já conferida pelo Veterinário
                  </label>
                ) : null}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Registrar Vacina
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              {activeVaccineDog.vaccines.length === 0 ? (
                <p className="py-4 text-center text-sm text-[#6D4C41]">
                  Nenhuma vacina cadastrada para {activeVaccineDog.name}.
                </p>
              ) : (
                activeVaccineDog.vaccines.map((v) => {
                  const isExpired = new Date(v.expiresAt) < new Date();
                  return (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE6DA] bg-white p-3.5 text-sm"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#3E2723]">
                            {v.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              isExpired
                                ? "bg-[#FDF3F2] text-[#8E2A20]"
                                : "bg-[#EEF7EA] text-[#2E6B24]"
                            }`}
                          >
                            {isExpired ? "Vencida" : "Em dia"}
                          </span>
                          {v.verifiedByVet ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3EE] px-2 py-0.5 text-[11px] font-semibold text-[#1E6B52]">
                              <CheckCircle2 className="h-3 w-3" />
                              Conferida por Vet
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-[#6D4C41]">
                          Aplicada em{" "}
                          {new Date(v.appliedAt).toLocaleDateString("pt-BR")} •
                          Validade:{" "}
                          {new Date(v.expiresAt).toLocaleDateString("pt-BR")}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {canVerifyVet ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleToggleVetVerification(v)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                              v.verifiedByVet
                                ? "border-[#B8DEC9] bg-[#E6F3EE] text-[#1E6B52]"
                                : "border-[#DFD2C0] bg-[#FAF6F0] text-[#7C4A21] hover:bg-[#EFE6DA]"
                            }`}
                          >
                            <Stethoscope className="h-3.5 w-3.5" />
                            {v.verifiedByVet ? "Conferido (Vet)" : "Conferir (Vet)"}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDeleteVaccine(v.id)}
                          aria-label={`Remover ${v.name}`}
                          className="cursor-pointer rounded-lg p-1.5 text-[#8E2A20] hover:bg-[#FDF3F2]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
