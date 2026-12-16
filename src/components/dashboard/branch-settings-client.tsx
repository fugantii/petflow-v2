"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeDollarSign,
  BellRing,
  Building2,
  CheckCircle2,
  Clock,
  Crosshair,
  ExternalLink,
  MapPin,
  QrCode,
  Save,
  Utensils,
} from "lucide-react";
import { saveBranchAction } from "@/app/actions/team-actions";
import type { BranchItem } from "@/components/dashboard/team-branch-client";
import {
  normalizeCoordinateText,
  parseCoordinateInput,
  parseCoordinatesOrMapsUrl,
} from "@/lib/geo";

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
  const [geofenceRadiusMeters, setGeofenceRadiusMeters] = useState(
    String(branch.geofenceRadiusMeters ?? 200)
  );
  const [mapsPasteInput, setMapsPasteInput] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);
  const [closingTime, setClosingTime] = useState(branch.closingTime);
  const [lateFeeToleranceMinutes, setLateFeeToleranceMinutes] = useState(
    String(branch.lateFeeToleranceMinutes ?? 10)
  );
  const [lateFeePerBlock, setLateFeePerBlock] = useState(
    String(branch.lateFeePerBlock)
  );
  const [lateFeeBlockMinutes, setLateFeeBlockMinutes] = useState(
    String(branch.lateFeeBlockMinutes ?? 30)
  );
  const [price1xWeek, setPrice1xWeek] = useState(
    String(branch.price1xWeek ?? 350)
  );
  const [price2xWeek, setPrice2xWeek] = useState(
    String(branch.price2xWeek ?? 620)
  );
  const [price3xWeek, setPrice3xWeek] = useState(
    String(branch.price3xWeek ?? 850)
  );
  const [price4xWeek, setPrice4xWeek] = useState(
    String(branch.price4xWeek ?? 1050)
  );
  const [price5xWeek, setPrice5xWeek] = useState(
    String(branch.price5xWeek ?? 1200)
  );
  const [extraDayPrice, setExtraDayPrice] = useState(
    String(branch.extraDayPrice ?? 110)
  );
  const [defaultHotelDailyRate, setDefaultHotelDailyRate] = useState(
    String(branch.defaultHotelDailyRate ?? 140)
  );
  const [hotelExtraHourRate, setHotelExtraHourRate] = useState(
    String(branch.hotelExtraHourRate ?? 25)
  );
  const [hotelExtraHourToleranceMinutes, setHotelExtraHourToleranceMinutes] =
    useState(String(branch.hotelExtraHourToleranceMinutes ?? 15));
  const [siblingDiscountPercent, setSiblingDiscountPercent] = useState(
    String(branch.siblingDiscountPercent ?? 10)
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
  const [pixKeyType, setPixKeyType] = useState(branch.pixKeyType ?? "EMAIL");
  const [pixKey, setPixKey] = useState(branch.pixKey ?? "");
  const [pixRecipientName, setPixRecipientName] = useState(
    branch.pixRecipientName ?? ""
  );
  const [pixCity, setPixCity] = useState(branch.pixCity ?? "SAO PAULO");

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

  function handleApplyMapsInput() {
    const parsed = parseCoordinatesOrMapsUrl(mapsPasteInput);
    if (!parsed) {
      setFeedback({
        type: "error",
        text: "Não foi possível identificar latitude e longitude neste texto/link. Exemplo: -23.52762, -46.73178 ou URL do Google Maps com @lat,lng.",
      });
      return;
    }
    setLatitude(String(parsed.latitude));
    setLongitude(String(parsed.longitude));
    setMapsPasteInput("");
    setFeedback({
      type: "success",
      text: "Coordenadas preenchidas! Confira no mapa e clique em Salvar Configurações da Filial.",
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const parsedLat = parseCoordinateInput(latitude);
    const parsedLng = parseCoordinateInput(longitude);

    if (latitude.trim() !== "" && (parsedLat === null || parsedLat < -90 || parsedLat > 90)) {
      setFeedback({
        type: "error",
        text: "Latitude inválida. Informe um número entre -90 e 90 (ex: -23.52762).",
      });
      return;
    }
    if (longitude.trim() !== "" && (parsedLng === null || parsedLng < -180 || parsedLng > 180)) {
      setFeedback({
        type: "error",
        text: "Longitude inválida. Informe um número entre -180 e 180 (ex: -46.73178).",
      });
      return;
    }
    if ((parsedLat !== null) !== (parsedLng !== null)) {
      setFeedback({
        type: "error",
        text: "Preencha tanto a Latitude quanto a Longitude (ou deixe ambos vazios).",
      });
      return;
    }

    startTransition(async () => {
      const res = await saveBranchAction({
        id: branch.id,
        name,
        address,
        phone,
        latitude: parsedLat,
        longitude: parsedLng,
        geofenceRadiusMeters: Number(geofenceRadiusMeters),
        closingTime,
        lateFeeToleranceMinutes: Number(lateFeeToleranceMinutes),
        lateFeePerBlock: Number(lateFeePerBlock),
        lateFeeBlockMinutes: Number(lateFeeBlockMinutes),
        price1xWeek: Number(price1xWeek),
        price2xWeek: Number(price2xWeek),
        price3xWeek: Number(price3xWeek),
        price4xWeek: Number(price4xWeek),
        price5xWeek: Number(price5xWeek),
        extraDayPrice: Number(extraDayPrice),
        defaultHotelDailyRate: Number(defaultHotelDailyRate),
        hotelExtraHourRate: Number(hotelExtraHourRate),
        hotelExtraHourToleranceMinutes: Number(hotelExtraHourToleranceMinutes),
        siblingDiscountPercent: Number(siblingDiscountPercent),
        maxDaycareCapacity: Number(maxDaycareCapacity),
        maxHotelCapacity: Number(maxHotelCapacity),
        breakfastTime,
        lunchTime,
        dinnerTime,
        medicationAdminAlertMinutes: Number(medicationAdminAlertMinutes),
        mealAdminAlertMinutes: Number(mealAdminAlertMinutes),
        pixKey: pixKey.trim() || null,
        pixKeyType: (pixKeyType || null) as
          | "CNPJ"
          | "CPF"
          | "EMAIL"
          | "PHONE"
          | "RANDOM"
          | null,
        pixRecipientName: pixRecipientName.trim() || null,
        pixCity: pixCity.trim() || "SAO PAULO",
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
          <div className="grid gap-4 sm:grid-cols-3">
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
                Bloco de Atraso (minutos) *
              </label>
              <input
                type="number"
                min="1"
                required
                value={lateFeeBlockMinutes}
                onChange={(e) => setLateFeeBlockMinutes(e.target.value)}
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
            <BadgeDollarSign className="h-4 w-4" />
            Tabela de Preços da Unidade (Creche, Hotel & Desconto Irmãos)
          </h3>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                1x / semana (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price1xWeek}
                onChange={(e) => setPrice1xWeek(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                2x / semana (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price2xWeek}
                onChange={(e) => setPrice2xWeek(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                3x / semana (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price3xWeek}
                onChange={(e) => setPrice3xWeek(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                4x / semana (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price4xWeek}
                onChange={(e) => setPrice4xWeek(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                5x / semana (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price5xWeek}
                onChange={(e) => setPrice5xWeek(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Dia Extra (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={extraDayPrice}
                onChange={(e) => setExtraDayPrice(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Diária de Hotel 24h (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={defaultHotelDailyRate}
                onChange={(e) => setDefaultHotelDailyRate(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Desconto 2º+ Cão / Irmãos (%) *
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                required
                value={siblingDiscountPercent}
                onChange={(e) => setSiblingDiscountPercent(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Valor por Hora Adicional de Hotel (R$/hora) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={hotelExtraHourRate}
                onChange={(e) => setHotelExtraHourRate(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Tolerância para Hora Adicional (minutos) *
              </label>
              <input
                type="number"
                min="0"
                max="60"
                required
                value={hotelExtraHourToleranceMinutes}
                onChange={(e) =>
                  setHotelExtraHourToleranceMinutes(e.target.value)
                }
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
          </div>

          <p className="mt-3 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] px-3.5 py-2.5 text-xs text-[#6D4C41]">
            Cada diária corresponde a 24 horas corridas a partir do horário de
            entrada. Horas excedentes após a tolerância são cobradas conforme o
            valor acima, limitadas ao teto de 1 nova diária.
          </p>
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
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[#7C4A21]">
                <MapPin className="h-4 w-4" />
                Geolocalização &amp; Portaria GPS
              </h3>
              {parseCoordinateInput(latitude) !== null &&
              parseCoordinateInput(longitude) !== null ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Portaria GPS Ativa (Raio: {geofenceRadiusMeters || 200}m)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  Geolocalização não configurada
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={geoLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA] disabled:opacity-50"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {geoLoading
                ? "Obtendo GPS..."
                : "Capturar minha localização atual (GPS)"}
            </button>
          </div>
          <p className="mb-4 text-xs text-[#6D4C41]">
            Utilizada apenas no servidor para validar a distância (Haversine) quando o tutor clica em &quot;Cheguei na Portaria&quot; no Portal do Tutor — sem rastreamento em segundo plano e sem gravar a localização do tutor (LGPD).
          </p>

          <div className="mb-4 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0]/70 p-3.5">
            <label className="mb-1.5 block text-xs font-semibold uppercase text-[#6D4C41]">
              Colar coordenadas ou link do Google Maps
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Ex: -23.52762, -46.73178 ou https://www.google.com/maps/place/.../@-23.52762,-46.73178,17z"
                value={mapsPasteInput}
                onChange={(e) => setMapsPasteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplyMapsInput();
                  }
                }}
                className="min-w-[220px] flex-1 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs text-[#3E2723]"
              />
              <button
                type="button"
                onClick={handleApplyMapsInput}
                className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-3.5 py-2 text-xs font-semibold text-[#7C4A21] transition hover:bg-[#EFE6DA]"
              >
                Preencher
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Latitude
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="-23.52762"
                value={latitude}
                onChange={(e) =>
                  setLatitude(normalizeCoordinateText(e.target.value))
                }
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Longitude
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="-46.73178"
                value={longitude}
                onChange={(e) =>
                  setLongitude(normalizeCoordinateText(e.target.value))
                }
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Raio de Validação (m)
              </label>
              <input
                type="number"
                min="50"
                max="2000"
                required
                value={geofenceRadiusMeters}
                onChange={(e) => setGeofenceRadiusMeters(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
              <p className="mt-1 text-[11px] text-[#8D6E63]">
                Entre 50m e 2000m (padrão: 200m)
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Tolerância Pós-Fechamento (min)
              </label>
              <input
                type="number"
                min="0"
                max="120"
                required
                value={lateFeeToleranceMinutes}
                onChange={(e) => setLateFeeToleranceMinutes(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
              <p className="mt-1 text-[11px] text-[#8D6E63]">
                Usada após {closingTime || "19:00"} (padrão: 10 min)
              </p>
            </div>
          </div>

          {parseCoordinateInput(latitude) !== null &&
          parseCoordinateInput(longitude) !== null ? (
            <div className="mt-3 flex justify-end">
              <a
                href={`https://www.google.com/maps?q=${encodeURIComponent(
                  `${parseCoordinateInput(latitude)},${parseCoordinateInput(longitude)}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C4A21] underline hover:text-[#5D3718]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Conferir ponto no Google Maps
              </a>
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
          <h3 className="mb-1 flex items-center gap-2 text-base font-semibold text-[#7C4A21]">
            <QrCode className="h-4 w-4" />
            Recebimento via Pix (Valor Exato)
          </h3>
          <p className="mb-4 text-xs text-[#6D4C41]">
            Configure a chave Pix da unidade para gerar QR Code e Pix Copia e Cola no valor exato das cobranças no Portal do Tutor (taxa zero).
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Tipo de Chave Pix
              </label>
              <select
                value={pixKeyType}
                onChange={(e) => setPixKeyType(e.target.value)}
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              >
                <option value="CNPJ">CNPJ</option>
                <option value="CPF">CPF</option>
                <option value="EMAIL">E-mail</option>
                <option value="PHONE">Telefone</option>
                <option value="RANDOM">Chave Aleatória (EVP)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Chave Pix
              </label>
              <input
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                placeholder="Ex: financeiro@suacreche.com.br ou CNPJ"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Nome do Recebedor (sem acentos, até 25 caracteres)
              </label>
              <input
                value={pixRecipientName}
                maxLength={25}
                onChange={(e) =>
                  setPixRecipientName(
                    e.target.value
                      .normalize("NFD")
                      .replace(/[\u0300-\u036f]/g, "")
                  )
                }
                placeholder="Ex: HAPPYDOG CRECHE"
                className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                Cidade (sem acentos, até 15 caracteres)
              </label>
              <input
                value={pixCity}
                maxLength={15}
                onChange={(e) =>
                  setPixCity(
                    e.target.value
                      .normalize("NFD")
                      .replace(/[\u0300-\u036f]/g, "")
                  )
                }
                placeholder="SAO PAULO"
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
