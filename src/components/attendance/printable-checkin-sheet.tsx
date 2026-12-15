"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import type { CheckinSheetData } from "@/lib/checkin-sheet";
import {
  ATTENDANCE_MODALITY_LABELS,
  DOG_SIZE_LABELS,
  MEDICATION_FORM_LABELS,
} from "@/lib/constants";
import { formatDateBR, formatShortDateBR, formatTimeSP } from "@/lib/date";

interface PrintableCheckinSheetProps {
  data: CheckinSheetData;
  backHref: string;
}

export function PrintableCheckinSheet({
  data,
  backHref,
}: PrintableCheckinSheetProps) {
  return (
    <div className="min-h-screen bg-[#FAF6F0] py-6 px-4 print:bg-white print:p-0">
      {/* Barra de ações (oculta na impressão) */}
      <div className="mx-auto mb-4 flex max-w-3xl items-center justify-between gap-3 print:hidden">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#653B19]"
        >
          <Printer className="h-4 w-4" />
          Imprimir / Salvar PDF
        </button>
      </div>

      {/* Folha A4 */}
      <article className="mx-auto max-w-3xl rounded-2xl border border-[#E6D9C8] bg-white p-8 text-[#3E2723] shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-2 print:shadow-none">
        {/* Cabeçalho com logo object-contain */}
        <header className="flex items-center justify-between gap-4 border-b-2 border-[#7C4A21] pb-4">
          <div className="flex items-center gap-4">
            {data.tenant.logoUrl ? (
              <Image
                src={data.tenant.logoUrl}
                alt={data.tenant.name}
                width={180}
                height={72}
                unoptimized
                className="h-16 w-auto max-w-[180px] object-contain"
              />
            ) : null}
            <div>
              <h1 className="text-xl font-bold text-[#3E2723]">
                {data.tenant.name}
              </h1>
              <p className="text-xs text-[#6D4C41]">
                Filial: {data.branch.name}
                {data.branch.phone ? ` • Tel: ${data.branch.phone}` : ""}
              </p>
              {data.branch.address ? (
                <p className="text-xs text-[#6D4C41]">{data.branch.address}</p>
              ) : null}
            </div>
          </div>

          <div className="text-right">
            <p className="text-xs font-bold uppercase tracking-wider text-[#7C4A21]">
              Ficha de Check-in
            </p>
            <p className="mt-0.5 text-sm font-semibold">
              {formatDateBR(data.attendance.date)}
            </p>
            <span
              className={`mt-1 inline-block rounded-md px-2.5 py-0.5 text-xs font-bold ${
                data.attendance.modality === "HOTEL"
                  ? "bg-amber-600 text-white"
                  : "bg-emerald-100 text-emerald-900"
              }`}
            >
              {ATTENDANCE_MODALITY_LABELS[data.attendance.modality] ??
                data.attendance.modality}
            </span>
          </div>
        </header>

        {/* Dados do Cão e Tutores */}
        <section className="mt-5 grid grid-cols-2 gap-4 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/50 p-4 print:bg-white">
          <div>
            <p className="text-[11px] font-bold uppercase text-[#7C4A21]">
              Dados do Cão
            </p>
            <p className="mt-1 text-base font-bold">{data.dog.name}</p>
            <p className="text-xs text-[#6D4C41]">
              Raça: {data.dog.breed} • Porte:{" "}
              {DOG_SIZE_LABELS[data.dog.size] ?? data.dog.size}
            </p>
            <p className="mt-1 text-xs">
              <strong>Entrada:</strong> {formatTimeSP(data.attendance.checkInAt)}
              {data.attendance.checkOutAt
                ? ` • Saída: ${formatTimeSP(data.attendance.checkOutAt)}`
                : ""}
            </p>
            {data.dog.allergies ? (
              <p className="mt-1 text-xs font-semibold text-[#8E2A20]">
                Alergias: {data.dog.allergies}
              </p>
            ) : null}
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase text-[#7C4A21]">
              Tutor & Emergência
            </p>
            <p className="mt-1 text-sm font-semibold">
              {data.tutors[0]?.name || "Não informado"}
            </p>
            <p className="text-xs text-[#6D4C41]">
              Tel. Tutor: {data.tutors[0]?.phone || "—"}
            </p>
            <p className="mt-1 text-xs">
              <strong>Emergência:</strong>{" "}
              {data.attendance.emergencyName || "—"} (
              {data.attendance.emergencyPhone || "—"})
            </p>
            {data.tutors[0]?.authorizedPickups ? (
              <p className="mt-1 text-xs text-[#6D4C41]">
                <strong>Autorizados:</strong>{" "}
                {data.tutors[0].authorizedPickups}
              </p>
            ) : null}
          </div>
        </section>

        {/* Pertences */}
        <section className="mt-5">
          <h2 className="border-b border-[#E6D9C8] pb-1 text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
            Pertences Entregues na Entrada
          </h2>
          {data.attendance.belongings.length === 0 ? (
            <p className="mt-2 text-xs text-[#6D4C41]">
              Nenhum pertence registrado na entrada.
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
              {data.attendance.belongings.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 rounded border border-[#E6D9C8] px-2.5 py-1.5"
                >
                  <span className="inline-block h-3.5 w-3.5 rounded-xs border border-[#7C4A21]" />
                  <span className="font-medium">{item}</span>
                </div>
              ))}
            </div>
          )}
          {data.attendance.belongingsNotes ? (
            <p className="mt-2 text-xs text-[#3E2723]">
              <strong>Observações de pertences:</strong>{" "}
              {data.attendance.belongingsNotes}
            </p>
          ) : null}
        </section>

        {/* Instruções do Tutor */}
        <section className="mt-5">
          <h2 className="border-b border-[#E6D9C8] pb-1 text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
            Recomendações e Instruções do Tutor
          </h2>
          <p className="mt-2 text-xs whitespace-pre-wrap leading-relaxed">
            {data.attendance.tutorInstructions ||
              "Nenhuma instrução adicional registrada."}
          </p>
          <p className="mt-2 text-xs text-[#6D4C41]">
            <strong>Refeições habilitadas:</strong>{" "}
            {[
              data.attendance.breakfastEnabled ? "Café" : null,
              data.attendance.lunchEnabled ? "Almoço" : null,
              data.attendance.dinnerEnabled ? "Jantar" : null,
            ]
              .filter(Boolean)
              .join(" • ") || "Nenhuma"}
          </p>
        </section>

        {/* Quadro de Medicações */}
        <section className="mt-5">
          <h2 className="border-b border-[#E6D9C8] pb-1 text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
            Quadro de Medicações & Controle de Doses
          </h2>
          {data.medications.length === 0 ? (
            <p className="mt-2 text-xs text-[#6D4C41]">
              Nenhuma medicação prescrita nesta ficha.
            </p>
          ) : (
            <div className="mt-2 space-y-3">
              {data.medications.map((med) => (
                <div
                  key={med.id}
                  className="rounded-xl border border-[#DFD2C0] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <p className="font-bold">
                      Remédio {med.slotIndex}: {med.medicationName}
                    </p>
                    <p className="text-[#6D4C41]">
                      {MEDICATION_FORM_LABELS[med.formType] ?? med.formType} •
                      Dosagem: <strong>{med.dosage}</strong> • {med.timesPerDay}
                      x/dia
                    </p>
                  </div>

                  <table className="mt-2 w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E6D9C8] text-[11px] text-[#6D4C41]">
                        <th className="py-1 pr-2">Conf.</th>
                        <th className="py-1 pr-2">Data</th>
                        <th className="py-1 pr-2">Horário Previsto</th>
                        <th className="py-1">Registro de Aplicação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {med.doseLogs.map((log) => (
                        <tr
                          key={log.id}
                          className="border-b border-[#EFE6DA] last:border-0"
                        >
                          <td className="py-1.5 pr-2">
                            <span className="inline-block h-3.5 w-3.5 rounded-xs border border-[#7C4A21] text-center leading-3">
                              {log.administeredAt ? "✓" : ""}
                            </span>
                          </td>
                          <td className="py-1.5 pr-2">
                            {formatShortDateBR(log.scheduledDate)}
                          </td>
                          <td className="py-1.5 pr-2 font-semibold">
                            {log.scheduledTime}
                          </td>
                          <td className="py-1.5">
                            {log.administeredAt
                              ? `Aplicado por ${
                                  log.administeredByName || "Equipe"
                                } às ${formatTimeSP(log.administeredAt)}`
                              : "____________________________________"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Anexo da receita (se imagem, inclui na impressão) */}
        {data.attendance.prescriptionAttachmentUrl &&
        data.attendance.prescriptionAttachmentType === "IMAGE" ? (
          <section className="mt-5 break-inside-avoid">
            <h2 className="border-b border-[#E6D9C8] pb-1 text-xs font-bold uppercase tracking-wide text-[#7C4A21]">
              Anexo da Receita / Instrução
            </h2>
            <div className="mt-2 flex justify-center rounded-xl border border-[#E6D9C8] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={data.attendance.prescriptionAttachmentUrl}
                alt="Receita anexada"
                className="max-h-64 w-auto object-contain"
              />
            </div>
          </section>
        ) : null}

        {/* Rodapé / Conferência de Devolução */}
        <footer className="mt-8 border-t border-[#E6D9C8] pt-4 text-xs">
          {data.attendance.checkoutBelongingsConfirmed ? (
            <p className="font-semibold text-emerald-800">
              ✓ Check-out e devolução de pertences confirmados por{" "}
              {data.attendance.checkoutConfirmedByName || "Equipe"} em{" "}
              {formatDateBR(data.attendance.checkoutConfirmedAt)} às{" "}
              {formatTimeSP(data.attendance.checkoutConfirmedAt)}.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-6 pt-4">
              <div className="border-t border-[#6D4C41] pt-1 text-center text-[11px] text-[#6D4C41]">
                Responsável pela Recepção / Equipe
              </div>
              <div className="border-t border-[#6D4C41] pt-1 text-center text-[11px] text-[#6D4C41]">
                De acordo na Retirada (Tutor / Autorizado)
              </div>
            </div>
          )}
        </footer>
      </article>
    </div>
  );
}
