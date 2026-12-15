"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Dog as DogIcon,
  FileText,
  Pill,
  Search,
  ShieldCheck,
  Sun,
} from "lucide-react";
import type { AttendanceModality, AttendanceStatus } from "@prisma/client";
import { CheckinSheetModal } from "@/components/attendance/checkin-sheet-modal";
import { CheckoutConfirmationModal } from "@/components/attendance/checkout-confirmation-modal";
import { ATTENDANCE_MODALITY_LABELS } from "@/lib/constants";
import { formatShortDateBR, formatTimeSP } from "@/lib/date";

export interface CheckoutQueueItem {
  id: string;
  dogId: string;
  dogName: string;
  dogBreed: string;
  dogPhotoUrl: string | null;
  tutorName: string;
  tutorPhone: string;
  modality: AttendanceModality;
  status: AttendanceStatus;
  date: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  belongingsCount: number;
  medicationCount: number;
  checkoutConfirmedByName: string | null;
}

interface CheckoutPageClientProps {
  presentItems: CheckoutQueueItem[];
  checkedOutTodayItems: CheckoutQueueItem[];
}

export function CheckoutPageClient({
  presentItems,
  checkedOutTodayItems,
}: CheckoutPageClientProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredPresent = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return presentItems;
    return presentItems.filter(
      (i) =>
        i.dogName.toLowerCase().includes(q) ||
        i.tutorName.toLowerCase().includes(q)
    );
  }, [presentItems, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-[#3E2723]">
            Check-out / Saída & Portaria
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Conferência obrigatória de pertences, medicações, autorizados e de acordo na retirada.
          </p>
        </div>

        <Link
          href="/dashboard/presenca"
          className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
        >
          Voltar para Presença
        </Link>
      </div>

      {feedback ? (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer text-emerald-800 underline"
          >
            Fechar
          </button>
        </div>
      ) : null}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8D6E63]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar cão ou tutor para dar saída..."
          className="w-full rounded-xl border border-[#DFD2C0] bg-white py-2.5 pr-3 pl-9 text-sm text-[#3E2723] outline-none focus:border-[#7C4A21]"
        />
      </div>

      {/* Em aberto */}
      <section className="space-y-3">
        <h3 className="text-base font-semibold text-[#3E2723]">
          Aguardando Retirada / Em Andamento ({filteredPresent.length})
        </h3>

        {filteredPresent.length === 0 ? (
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-8 text-center">
            <DogIcon className="mx-auto h-9 w-9 text-[#8D6E63]" />
            <p className="mt-2 text-sm font-semibold text-[#3E2723]">
              Nenhum cão em aberto para check-out.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredPresent.map((item) => {
              const isHotel = item.modality === "HOTEL";
              return (
                <div
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4 shadow-xs ${
                    isHotel
                      ? "border-2 border-amber-400 border-l-8 border-l-amber-600 bg-amber-50/90"
                      : "border border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50/70"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    {item.dogPhotoUrl ? (
                      <Image
                        src={item.dogPhotoUrl}
                        alt={item.dogName}
                        width={48}
                        height={48}
                        unoptimized
                        className="h-12 w-12 rounded-full border border-[#E6D9C8] object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E6D9C8] bg-white text-[#7C4A21]">
                        <DogIcon className="h-6 w-6" />
                      </div>
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSheetId(item.id)}
                          className="cursor-pointer text-base font-semibold text-[#3E2723] hover:underline"
                        >
                          {item.dogName}
                        </button>
                        {isHotel ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            <BedDouble className="h-3 w-3" />
                            HOTEL
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <Sun className="h-3 w-3" />
                            {ATTENDANCE_MODALITY_LABELS[item.modality] ??
                              item.modality}
                          </span>
                        )}
                        {item.medicationCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#7C4A21]">
                            <Pill className="h-3 w-3" />
                            {item.medicationCount} remédio(s)
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#6D4C41]">
                        Tutor: {item.tutorName || "Não informado"} • Entrada{" "}
                        {formatShortDateBR(item.date)} às{" "}
                        {formatTimeSP(item.checkInAt)} • {item.belongingsCount}{" "}
                        pertence(s)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSheetId(item.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Ficha Check-in
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutId(item.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Realizar Check-out
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Finalizados hoje */}
      {checkedOutTodayItems.length > 0 ? (
        <section className="space-y-3 border-t border-[#E6D9C8] pt-5">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[#6D4C41]">
            Saídas Concluídas Hoje ({checkedOutTodayItems.length})
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            {checkedOutTodayItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6D9C8] bg-white p-3.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSheetId(item.id)}
                      className="cursor-pointer text-sm font-semibold text-[#3E2723] hover:underline"
                    >
                      {item.dogName}
                    </button>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        item.modality === "HOTEL"
                          ? "bg-amber-600 text-white"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {item.modality === "HOTEL" ? "HOTEL" : "Creche"}
                    </span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#6D4C41]">
                    <Clock className="h-3 w-3" />
                    Saída {formatTimeSP(item.checkOutAt)} •{" "}
                    <ShieldCheck className="h-3 w-3 text-emerald-700" />
                    Conferido por {item.checkoutConfirmedByName || "Equipe"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSheetId(item.id)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6DA]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#7C4A21]" />
                  Ficha Check-in
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <CheckinSheetModal
        attendanceId={sheetId}
        onClose={() => setSheetId(null)}
        onUpdated={() => router.refresh()}
      />

      <CheckoutConfirmationModal
        attendanceId={checkoutId}
        onClose={() => setCheckoutId(null)}
        onCompleted={(msg) => {
          setCheckoutId(null);
          setFeedback(msg);
          router.refresh();
        }}
      />
    </div>
  );
}
