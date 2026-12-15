"use client";

import { useState } from "react";
import {
  BedDouble,
  Clock,
  FileText,
  Pill,
  ShieldCheck,
} from "lucide-react";
import type { AttendanceStatus } from "@prisma/client";
import { CheckinSheetModal } from "@/components/attendance/checkin-sheet-modal";
import { formatDateBR, formatTimeSP } from "@/lib/date";

export interface TutorHotelStayItem {
  id: string;
  dogId: string;
  dogName: string;
  branchName: string;
  date: string;
  status: AttendanceStatus;
  checkInAt: string | null;
  checkOutAt: string | null;
  belongingsCount: number;
  medicationCount: number;
  checkoutBelongingsConfirmed: boolean;
  checkoutConfirmedByName: string | null;
  checkoutConfirmedAt: string | null;
}

interface TutorStaysSectionProps {
  stays: TutorHotelStayItem[];
}

export function TutorStaysSection({ stays }: TutorStaysSectionProps) {
  const [selectedStayId, setSelectedStayId] = useState<string | null>(null);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BedDouble className="h-5 w-5 text-amber-700" />
          <h2 className="text-xl font-semibold text-[#3E2723]">
            Estadias & Registros de Hotel ({stays.length})
          </h2>
        </div>
      </div>

      {stays.length === 0 ? (
        <div className="rounded-2xl border border-[#E6D9C8] bg-white p-6 text-center">
          <BedDouble className="mx-auto h-8 w-8 text-[#8D6E63]" />
          <p className="mt-2 text-sm font-semibold text-[#3E2723]">
            Nenhuma hospedagem de Hotel registrada ainda
          </p>
          <p className="mt-1 text-xs text-[#6D4C41]">
            Quando seus cães fizerem check-in no Hotel, a ficha completa com pertences e medicações aparecerá aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {stays.map((stay) => {
            const isOngoing = stay.status === "PRESENT";
            return (
              <div
                key={stay.id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4 shadow-xs ${
                  isOngoing
                    ? "border-2 border-amber-400 border-l-8 border-l-amber-600 bg-amber-50/90"
                    : "border border-[#E6D9C8] bg-white"
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-[#3E2723]">
                      {stay.dogName}
                    </h3>
                    <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      HOTEL
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isOngoing
                          ? "bg-amber-200 text-amber-950"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {isOngoing ? "Hospedado agora" : "Concluída"}
                    </span>
                    {stay.medicationCount > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0] px-2 py-0.5 text-[11px] font-semibold text-[#7C4A21]">
                        <Pill className="h-3 w-3" />
                        {stay.medicationCount} remédio(s)
                      </span>
                    ) : null}
                  </div>

                  <p className="flex flex-wrap items-center gap-2 text-xs text-[#6D4C41]">
                    <span>{stay.branchName}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#7C4A21]" />
                      Entrada: {formatDateBR(stay.date)} às{" "}
                      {formatTimeSP(stay.checkInAt)}
                    </span>
                    {stay.checkOutAt ? (
                      <span>
                        • Saída: {formatTimeSP(stay.checkOutAt)}
                      </span>
                    ) : null}
                    {stay.belongingsCount > 0 ? (
                      <span>• {stay.belongingsCount} pertence(s)</span>
                    ) : null}
                  </p>

                  {stay.checkoutBelongingsConfirmed ? (
                    <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                      Devolução confirmada no check-out por{" "}
                      {stay.checkoutConfirmedByName || "Equipe"} às{" "}
                      {formatTimeSP(stay.checkoutConfirmedAt)}
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedStayId(stay.id)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Ver Ficha de Check-in
                </button>
              </div>
            );
          })}
        </div>
      )}

      <CheckinSheetModal
        attendanceId={selectedStayId}
        isTutorView
        onClose={() => setSelectedStayId(null)}
      />
    </section>
  );
}
