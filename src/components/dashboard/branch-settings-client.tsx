"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  Building2,
  Clock,
  Crosshair,
  MapPin,
  Save,
  Utensils,
} from "lucide-react";
import { saveBranchAction } from "@/app/actions/team-actions";
import type { BranchItem } from "@/components/dashboard/team-branch-client";

interface BranchSettingsClientProps {
  branch: BranchItem;
}

export function BranchSettingsClient({ branch }: BranchSettingsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [name, setName] = useState(branch.name);
  const [address, setAddress] = useState(branch.address ?? "");
  const [phone, setPhone] = useState(branch.phone ?? "");
  const [latitude, setLatitude] = useState(
    branch.latitude !== null && branch.latitude !== undefined
      ? String(branch.latitude)
      : ""
  );
  const [longitude, setLongitude] = useState(
    branch.longitude !== null && branch.longitude !== undefined
      ? String(branch.longitude)
      : ""
  );
  const [geoLoading, setGeoLoading] = useState(false);
  const [closingTime, setClosingTime] = useState(branch.closingTime);
  const [lateFeePerBlock, setLateFeePerBlock] = useState(
    String(branch.lateFeePerBlock)
  );
  const [maxDaycareCapacity, setMaxDaycareCapacity] = useState(
    String(branch.maxDaycareCapacity)
  );
  const [maxHotelCapacity, setMaxHotelCapacity] = useState(
    String(branch.maxHotelCapacity)
  );
  const [breakfastTime, setBreakfastTime] = useState(branch.breakfastTime);
  const [lunchTime, setLunchTime] = useState(branch.lunchTime);
  const [dinnerTime, setDinnerTime] = useState(branch.dinnerTime);
  const [medicationAdminAlertMinutes, setMedicationAdminAlertMinutes] =
    useState(String(branch.medicationAdminAlertMinutes));
  const [mealAdminAlertMinutes, setMealAdminAlertMinutes] = useState(
    String(branch.mealAdminAlertMinutes)
  );

  function handleUseCurrentLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setFeedback({
        type: "error",
        text: "Seu navegador não suporta geolocalização.",
      });
      return;
    }
    setGeoLoading(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setGeoLoading(false);
        setFeedback({
          type: "success",
          text: "Coordenadas capturadas! Clique em Salvar Configurações da Filial para confirmar.",
        });
      },
      (err) => {
        setGeoLoading(false);
        setFeedback({
          type: "error",
          text:
            err.code === 1
              ? "Permissão de localização negada pelo navegador."
              : "Não foi possível obter sua localização atual.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await saveBranchAction({
        id: branch.id,
        name,
        address,
        phone,
        latitude: latitude.trim() === "" ? null : Number(latitude),
        longitude: longitude.trim() === "" ? null : Number(longitude),
        closingTime,
        lateFeePerBlock: Number(lateFeePerBlock),
        maxDaycareCapacity: Number(maxDaycareCapacity),
        maxHotelCapacity: Number(maxHotelCapacity),
        breakfastTime,
        lunchTime,
        dinnerTime,
        medicationAdminAlertMinutes: Number(medicationAdminAlertMinutes),
        mealAdminAlertMinutes: Number(mealAdminAlertMinutes),
      });

      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        router.refresh();
      }
    });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#3E2723]">
          Configurações Operacionais da Filial Ativa
        </h2>
        <p className="text-sm text-[#6D4C41]">
          Parâmetros exclusivos da unidade <strong>{branch.name}</strong>. Troque a filial no seletor do topo para configurar outra unidade.
        </p>
      </div>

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

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
          <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-[#7C4A21]">
            <Building2 className="h-4 w-4" />
            Dados Gerais & Capacidade
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Nome da Filial *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Endereço
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Telefone
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Capacidade Máxima — Creche *
              </label>
              <input
                type="number"
                min="1"
                required
                value={maxDaycareCapacity}
                onChange={(e) => setMaxDaycareCapacity(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Capacidade Máxima — Hotel *
              </label>
              <input
                type="number"
                min="0"
                required
                value={maxHotelCapacity}
                onChange={(e) => setMaxHotelCapacity(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
          <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-[#7C4A21]">
            <Clock className="h-4 w-4" />
            Fechamento & Taxa de Atraso
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Horário de Fechamento *
              </label>
              <input
                type="time"
                required
                value={closingTime}
                onChange={(e) => setClosingTime(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Taxa de Atraso por Bloco (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={lateFeePerBlock}
                onChange={(e) => setLateFeePerBlock(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
          <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-[#7C4A21]">
            <Utensils className="h-4 w-4" />
            Horários de Refeição da Unidade
          </h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Café da Manhã *
              </label>
              <input
                type="time"
                required
                value={breakfastTime}
                onChange={(e) => setBreakfastTime(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Almoço *
              </label>
              <input
                type="time"
                required
                value={lunchTime}
                onChange={(e) => setLunchTime(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Jantar *
              </label>
              <input
                type="time"
                required
                value={dinnerTime}
                onChange={(e) => setDinnerTime(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
          <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-[#7C4A21]">
            <BellRing className="h-4 w-4" />
            Tempos de Alerta para Admins
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Alerta de Medicação (minutos) *
              </label>
              <input
                type="number"
                min="5"
                required
                value={medicationAdminAlertMinutes}
                onChange={(e) => setMedicationAdminAlertMinutes(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
              <p className="mt-1 text-xs text-[#8D6E63]">Padrão recomendado: 60 min</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Alerta de Refeição (minutos) *
              </label>
              <input
                type="number"
                min="5"
                required
                value={mealAdminAlertMinutes}
                onChange={(e) => setMealAdminAlertMinutes(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
              <p className="mt-1 text-xs text-[#8D6E63]">Padrão recomendado: 120 min</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#7C4A21]">
              <MapPin className="h-4 w-4" />
              Geolocalização da Portaria (Opcional • LGPD)
            </h3>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={geoLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA] disabled:opacity-50"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {geoLoading ? "Obtendo GPS..." : "Usar minha localização atual"}
            </button>
          </div>
          <p className="mb-4 text-xs text-[#6D4C41]">
            Utilizada apenas para confirmar quando o tutor clica em &quot;Cheguei na Portaria&quot; no Portal do Tutor (sem rastreamento em segundo plano).
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Latitude
              </label>
              <input
                type="number"
                step="any"
                placeholder="-23.550520"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Longitude
              </label>
              <input
                type="number"
                step="any"
                placeholder="-46.633308"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {isPending ? "Salvando..." : "Salvar Configurações da Filial"}
          </button>
        </div>
      </form>
    </div>
  );
}
