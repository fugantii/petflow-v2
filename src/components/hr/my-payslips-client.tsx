"use client";

import { useState } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Printer,
  ShieldCheck,
  X,
} from "lucide-react";
import type { PayrollStatus } from "@prisma/client";
import { formatDateBR } from "@/lib/date";
import { formatCurrencyBRL, formatReferenceMonthLabel } from "@/lib/pricing";

export interface MyPayslipItem {
  id: string;
  branchName: string;
  referenceMonth: string;
  baseSalary: number;
  bonus: number;
  deductions: number;
  netAmount: number;
  pixKey: string | null;
  status: PayrollStatus;
  paidAt: string | null;
  receiptUrl: string | null;
}

interface MyPayslipsClientProps {
  employeeName: string;
  employeeEmail: string;
  tenantName: string;
  tenantLogoUrl: string | null;
  payslips: MyPayslipItem[];
}

export function MyPayslipsClient({
  employeeName,
  employeeEmail,
  tenantName,
  tenantLogoUrl,
  payslips,
}: MyPayslipsClientProps) {
  const [printingSlip, setPrintingSlip] = useState<MyPayslipItem | null>(null);

  return (
    <>
      <div className={`space-y-6 ${printingSlip ? "print:hidden" : ""}`}>
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
            <FileText className="h-5 w-5 text-[#7C4A21]" />
            Meus Holerites & Recibos
          </h2>
          <p className="text-sm text-[#6D4C41]">
            Acesso privado e exclusivo aos seus demonstrativos de pagamento em{" "}
            <strong>{tenantName}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-[#E6D9C8] bg-[#FAF6F0] px-4 py-3 text-xs font-medium text-[#6D4C41]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#7C4A21]" />
          Isolamento estrito ativo: apenas os holerites vinculados ao seu usuário ({employeeName}) são exibidos nesta página.
        </div>

        {payslips.length === 0 ? (
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-8 text-center text-sm text-[#6D4C41]">
            Nenhum holerite lançado para o seu usuário ainda.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {payslips.map((slip) => (
              <div
                key={slip.id}
                className="space-y-3 rounded-2xl border border-[#E6D9C8] bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-bold text-[#3E2723]">
                      Competência {formatReferenceMonthLabel(slip.referenceMonth)}
                    </p>
                    <p className="text-xs text-[#6D4C41]">{slip.branchName}</p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                      slip.status === "PAID"
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {slip.status === "PAID" ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Pago
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5" />
                        Pendente
                      </>
                    )}
                  </span>
                </div>

                <div className="space-y-1.5 rounded-xl bg-[#FAF6F0] p-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#6D4C41]">Salário Base</span>
                    <span className="font-semibold text-[#3E2723]">
                      {formatCurrencyBRL(slip.baseSalary)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6D4C41]">Bônus / Comissões</span>
                    <span className="font-semibold text-emerald-700">
                      + {formatCurrencyBRL(slip.bonus)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6D4C41]">Descontos</span>
                    <span className="font-semibold text-[#8E2A20]">
                      - {formatCurrencyBRL(slip.deductions)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#DFD2C0] pt-1.5 text-sm font-bold text-[#3E2723]">
                    <span>Líquido</span>
                    <span className="text-[#7C4A21]">
                      {formatCurrencyBRL(slip.netAmount)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6D4C41]">
                  <div>
                    {slip.paidAt ? (
                      <span>Pago em {formatDateBR(slip.paidAt)}</span>
                    ) : (
                      <span>Aguardando pagamento</span>
                    )}
                    {slip.pixKey ? <span> • PIX: {slip.pixKey}</span> : null}
                  </div>

                  <div className="flex items-center gap-2">
                    {slip.receiptUrl ? (
                      <a
                        href={slip.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-[#DFD2C0] bg-white px-2.5 py-1.5 font-semibold text-[#7C4A21] hover:bg-[#FAF6F0]"
                      >
                        Comprovante
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setPrintingSlip(slip)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3 py-1.5 font-semibold text-white hover:bg-[#653B19]"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Imprimir Holerite
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {printingSlip ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-2xl rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-2xl print:border-none print:shadow-none">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3 print:hidden">
              <h3 className="text-sm font-bold text-[#3E2723]">
                Holerite —{" "}
                {formatReferenceMonthLabel(printingSlip.referenceMonth)}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir / Salvar PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPrintingSlip(null)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white p-2 text-[#3E2723]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-5 text-sm text-[#3E2723]">
              <div className="flex items-center justify-between border-b-2 border-[#7C4A21] pb-4">
                <div className="flex items-center gap-3">
                  {tenantLogoUrl ? (
                    <Image
                      src={tenantLogoUrl}
                      alt={tenantName}
                      width={120}
                      height={48}
                      unoptimized
                      className="h-12 w-auto max-w-[120px] object-contain"
                    />
                  ) : null}
                  <div>
                    <p className="text-xs font-bold uppercase text-[#7C4A21]">
                      Demonstrativo Individual • PetFlow
                    </p>
                    <h2 className="text-base font-bold">
                      {tenantName} — {printingSlip.branchName}
                    </h2>
                  </div>
                </div>
                <div className="text-right text-xs text-[#6D4C41]">
                  Competência:{" "}
                  <strong>
                    {formatReferenceMonthLabel(printingSlip.referenceMonth)}
                  </strong>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-4 text-xs">
                <p>
                  <strong>Colaborador:</strong> {employeeName}
                </p>
                <p>
                  <strong>E-mail:</strong> {employeeEmail}
                </p>
                {printingSlip.pixKey ? (
                  <p>
                    <strong>Chave PIX:</strong> {printingSlip.pixKey}
                  </p>
                ) : null}
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF6F0] text-left text-[#6D4C41]">
                    <th className="border border-[#E6D9C8] p-2.5">Rubrica</th>
                    <th className="border border-[#E6D9C8] p-2.5 text-right">
                      Valor
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-[#E6D9C8] p-2.5">
                      Salário Base
                    </td>
                    <td className="border border-[#E6D9C8] p-2.5 text-right">
                      {formatCurrencyBRL(printingSlip.baseSalary)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#E6D9C8] p-2.5">
                      Bônus / Comissões
                    </td>
                    <td className="border border-[#E6D9C8] p-2.5 text-right text-emerald-700">
                      + {formatCurrencyBRL(printingSlip.bonus)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#E6D9C8] p-2.5">Descontos</td>
                    <td className="border border-[#E6D9C8] p-2.5 text-right text-[#8E2A20]">
                      - {formatCurrencyBRL(printingSlip.deductions)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-[#FAF6F0] font-bold">
                    <td className="border border-[#E6D9C8] p-2.5">
                      VALOR LÍQUIDO
                    </td>
                    <td className="border border-[#E6D9C8] p-2.5 text-right text-base text-[#7C4A21]">
                      {formatCurrencyBRL(printingSlip.netAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <p className="text-xs text-[#6D4C41]">
                Status:{" "}
                <strong>
                  {printingSlip.status === "PAID"
                    ? `Pago em ${formatDateBR(printingSlip.paidAt)}`
                    : "Pendente de pagamento"}
                </strong>
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
