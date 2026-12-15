"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Plus,
  Printer,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { PayrollStatus } from "@prisma/client";
import {
  markPayrollPaidAction,
  saveStaffPayrollAction,
} from "@/app/actions/payroll-actions";
import { JOB_ROLE_LABELS } from "@/lib/constants";
import { formatDateBR, getSaoPauloTodayDateString } from "@/lib/date";
import {
  formatCurrencyBRL,
  formatReferenceMonthLabel,
  roundCurrency,
} from "@/lib/pricing";

export interface HrPayrollRecordItem {
  id: string;
  userId: string;
  baseSalary: number;
  bonus: number;
  deductions: number;
  netAmount: number;
  pixKey: string | null;
  status: PayrollStatus;
  paidAt: string | null;
  receiptUrl: string | null;
}

export interface HrStaffMemberRow {
  userId: string;
  name: string;
  email: string;
  jobRoles: string[];
  payroll: HrPayrollRecordItem | null;
}

interface HrPayrollClientProps {
  tenantName: string;
  tenantLogoUrl: string | null;
  branchName: string;
  referenceMonth: string;
  staffRows: HrStaffMemberRow[];
}

export function HrPayrollClient({
  tenantName,
  tenantLogoUrl,
  branchName,
  referenceMonth,
  staffRows,
}: HrPayrollClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal Lançar/Editar Folha
  const [editingRow, setEditingRow] = useState<HrStaffMemberRow | null>(null);
  const [baseSalary, setBaseSalary] = useState("0");
  const [bonus, setBonus] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const [pixKey, setPixKey] = useState("");
  const [status, setStatus] = useState<PayrollStatus>("PENDING");
  const [receiptUrl, setReceiptUrl] = useState("");

  // Recibo para Impressão A4
  const [printingRow, setPrintingRow] = useState<HrStaffMemberRow | null>(null);

  const stats = useMemo(() => {
    const totalNet = staffRows.reduce(
      (acc, r) => acc + (r.payroll?.netAmount ?? 0),
      0
    );
    const totalPaid = staffRows.reduce(
      (acc, r) =>
        acc + (r.payroll?.status === "PAID" ? r.payroll.netAmount : 0),
      0
    );
    const totalPending = staffRows.reduce(
      (acc, r) =>
        acc + (r.payroll?.status === "PENDING" ? r.payroll.netAmount : 0),
      0
    );
    return { totalNet, totalPaid, totalPending };
  }, [staffRows]);

  const previewNetAmount = useMemo(() => {
    const b = Number(baseSalary) || 0;
    const bn = Number(bonus) || 0;
    const d = Number(deductions) || 0;
    return roundCurrency(Math.max(0, b + bn - d));
  }, [baseSalary, bonus, deductions]);

  function openPayrollModal(row: HrStaffMemberRow) {
    setEditingRow(row);
    setBaseSalary(String(row.payroll?.baseSalary ?? 0));
    setBonus(String(row.payroll?.bonus ?? 0));
    setDeductions(String(row.payroll?.deductions ?? 0));
    setPixKey(row.payroll?.pixKey ?? "");
    setStatus(row.payroll?.status ?? "PENDING");
    setReceiptUrl(row.payroll?.receiptUrl ?? "");
  }

  function handleSavePayroll(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRow) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await saveStaffPayrollAction({
        id: editingRow.payroll?.id,
        userId: editingRow.userId,
        referenceMonth,
        baseSalary: Number(baseSalary),
        bonus: Number(bonus),
        deductions: Number(deductions),
        pixKey,
        status,
        receiptUrl,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setEditingRow(null);
        router.refresh();
      }
    });
  }

  function handleMarkPaid(payrollId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await markPayrollPaidAction(payrollId);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    });
  }

  return (
    <>
      <div className={`space-y-6 ${printingRow ? "print:hidden" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-[#3E2723]">
              <Users className="h-5 w-5 text-[#7C4A21]" />
              RH & Folha de Pagamento — {branchName}
            </h2>
            <p className="text-sm text-[#6D4C41]">
              Lançamento de salários, bônus, descontos e holerites da equipe. Pagamentos marcados como pagos entram automaticamente nas saídas do Livro-Caixa.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold uppercase text-[#6D4C41]">
              Competência:
            </label>
            <input
              type="month"
              value={referenceMonth}
              onChange={(e) => {
                if (/^\d{4}-\d{2}$/.test(e.target.value)) {
                  router.push(`/dashboard/rh?month=${e.target.value}`);
                }
              }}
              className="rounded-xl border border-[#DFD2C0] bg-white px-3 py-2 text-sm font-semibold text-[#3E2723]"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase text-[#6D4C41]">
              Total Folha ({formatReferenceMonthLabel(referenceMonth)})
            </p>
            <p className="mt-2 text-2xl font-bold text-[#3E2723]">
              {formatCurrencyBRL(stats.totalNet)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase text-[#6D4C41]">
              Pago (Livro-Caixa)
            </p>
            <p className="mt-2 text-2xl font-bold text-emerald-700">
              {formatCurrencyBRL(stats.totalPaid)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6D9C8] bg-white p-4 shadow-xs">
            <p className="text-xs font-semibold uppercase text-[#6D4C41]">
              Pendente de Pagamento
            </p>
            <p className="mt-2 text-2xl font-bold text-amber-700">
              {formatCurrencyBRL(stats.totalPending)}
            </p>
          </div>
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

        <div className="overflow-hidden rounded-2xl border border-[#E6D9C8] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-[#EFE6DA] bg-[#FAF6F0] text-xs font-semibold uppercase text-[#6D4C41]">
                <tr>
                  <th className="px-4 py-3">Colaborador</th>
                  <th className="px-4 py-3 text-right">Salário Base</th>
                  <th className="px-4 py-3 text-right">Bônus</th>
                  <th className="px-4 py-3 text-right">Descontos</th>
                  <th className="px-4 py-3 text-right">Líquido</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE6DA]">
                {staffRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-sm text-[#6D4C41]"
                    >
                      Nenhum colaborador ativo encontrado para esta filial.
                    </td>
                  </tr>
                ) : (
                  staffRows.map((row) => {
                    const p = row.payroll;
                    const rolesText = row.jobRoles
                      .map((r) => JOB_ROLE_LABELS[r] ?? r)
                      .join(" / ");
                    return (
                      <tr key={row.userId} className="hover:bg-[#FAF6F0]/40">
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#3E2723]">
                            {row.name}
                          </p>
                          <p className="text-xs text-[#6D4C41]">
                            {rolesText || "Equipe"} • {row.email}
                          </p>
                          {p?.pixKey ? (
                            <p className="text-[11px] text-[#7C4A21]">
                              PIX: {p.pixKey}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs text-[#3E2723]">
                          {p ? formatCurrencyBRL(p.baseSalary) : "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs text-emerald-700">
                          {p ? formatCurrencyBRL(p.bonus) : "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs text-[#8E2A20]">
                          {p ? formatCurrencyBRL(p.deductions) : "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-[#3E2723]">
                          {p ? formatCurrencyBRL(p.netAmount) : "Não lançado"}
                        </td>
                        <td className="px-4 py-3.5">
                          {p ? (
                            <div>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  p.status === "PAID"
                                    ? "bg-emerald-100 text-emerald-900"
                                    : "bg-amber-100 text-amber-900"
                                }`}
                              >
                                {p.status === "PAID" ? "Pago" : "Pendente"}
                              </span>
                              {p.paidAt ? (
                                <p className="mt-0.5 text-[10px] text-[#6D4C41]">
                                  {formatDateBR(p.paidAt)}
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-xs text-[#8D6E63]">
                              Sem lançamento
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openPayrollModal(row)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3E2723] hover:bg-[#FAF6F0]"
                            >
                              {p ? (
                                <>
                                  <Edit3 className="h-3.5 w-3.5 text-[#7C4A21]" />
                                  Editar
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3.5 w-3.5 text-[#7C4A21]" />
                                  Lançar Folha
                                </>
                              )}
                            </button>

                            {p && p.status === "PENDING" ? (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleMarkPaid(p.id)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Marcar como Pago
                              </button>
                            ) : null}

                            {p ? (
                              <button
                                type="button"
                                onClick={() => setPrintingRow(row)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-semibold text-[#7C4A21] hover:bg-[#EFE6DA]"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                Imprimir Recibo
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MODAL LANÇAR / EDITAR HOLERITE */}
      {editingRow ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 print:hidden">
          <div className="w-full max-w-lg rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3">
              <div>
                <h3 className="text-lg font-semibold text-[#3E2723]">
                  Folha — {editingRow.name}
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  Competência {formatReferenceMonthLabel(referenceMonth)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="cursor-pointer rounded-lg p-1.5 text-[#6D4C41] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePayroll} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Salário Base (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={baseSalary}
                    onChange={(e) => setBaseSalary(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Bônus / Comissões
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={bonus}
                    onChange={(e) => setBonus(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Descontos (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={deductions}
                    onChange={(e) => setDeductions(e.target.value)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[#FAF6F0] px-4 py-3 text-sm font-bold text-[#3E2723]">
                <span className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-[#7C4A21]" />
                  Valor Líquido Calculado
                </span>
                <span className="text-lg text-[#7C4A21]">
                  {formatCurrencyBRL(previewNetAmount)}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Chave PIX
                  </label>
                  <input
                    value={pixKey}
                    onChange={(e) => setPixKey(e.target.value)}
                    placeholder="CPF, E-mail, Celular ou Aleatória"
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PayrollStatus)}
                    className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                  >
                    <option value="PENDING">Pendente</option>
                    <option value="PAID">Pago</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Link do Comprovante / Holerite (opcional)
                </label>
                <input
                  value={receiptUrl}
                  onChange={(e) => setReceiptUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EFE6DA] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="cursor-pointer rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-xl bg-[#7C4A21] px-5 py-2 text-sm font-semibold text-white hover:bg-[#653B19] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Salvar Folha"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* MODAL IMPRESSÃO RECIBO / HOLERITE */}
      {printingRow && printingRow.payroll ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-2xl rounded-2xl border border-[#E6D9C8] bg-white p-6 shadow-2xl print:border-none print:shadow-none">
            <div className="mb-4 flex items-center justify-between border-b border-[#EFE6DA] pb-3 print:hidden">
              <h3 className="text-sm font-bold text-[#3E2723]">
                Recibo / Holerite — {printingRow.name}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#653B19]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPrintingRow(null)}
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
                      Demonstrativo de Pagamento • PetFlow
                    </p>
                    <h2 className="text-base font-bold">
                      {tenantName} — {branchName}
                    </h2>
                  </div>
                </div>
                <div className="text-right text-xs text-[#6D4C41]">
                  <p>
                    Competência:{" "}
                    <strong>{formatReferenceMonthLabel(referenceMonth)}</strong>
                  </p>
                  <p>Emissão: {formatDateBR(getSaoPauloTodayDateString())}</p>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] p-4 text-xs">
                <p>
                  <strong>Colaborador:</strong> {printingRow.name}
                </p>
                <p>
                  <strong>E-mail:</strong> {printingRow.email} •{" "}
                  <strong>Funções:</strong>{" "}
                  {printingRow.jobRoles
                    .map((r) => JOB_ROLE_LABELS[r] ?? r)
                    .join(" / ")}
                </p>
                {printingRow.payroll.pixKey ? (
                  <p>
                    <strong>Chave PIX:</strong> {printingRow.payroll.pixKey}
                  </p>
                ) : null}
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF6F0] text-left text-[#6D4C41]">
                    <th className="border border-[#E6D9C8] p-2.5">Descrição</th>
                    <th className="border border-[#E6D9C8] p-2.5 text-right">
                      Valor
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-[#E6D9C8] p-2.5">
                      Salário Base / Remuneração Fixa
                    </td>
                    <td className="border border-[#E6D9C8] p-2.5 text-right">
                      {formatCurrencyBRL(printingRow.payroll.baseSalary)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#E6D9C8] p-2.5">
                      Bônus / Comissões / Adicionais
                    </td>
                    <td className="border border-[#E6D9C8] p-2.5 text-right text-emerald-700">
                      + {formatCurrencyBRL(printingRow.payroll.bonus)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#E6D9C8] p-2.5">Descontos</td>
                    <td className="border border-[#E6D9C8] p-2.5 text-right text-[#8E2A20]">
                      - {formatCurrencyBRL(printingRow.payroll.deductions)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-[#FAF6F0] font-bold">
                    <td className="border border-[#E6D9C8] p-2.5">
                      VALOR LÍQUIDO A RECEBER / PAGO
                    </td>
                    <td className="border border-[#E6D9C8] p-2.5 text-right text-base text-[#7C4A21]">
                      {formatCurrencyBRL(printingRow.payroll.netAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6D4C41]">
                <span>
                  Status:{" "}
                  <strong>
                    {printingRow.payroll.status === "PAID"
                      ? `Pago em ${formatDateBR(printingRow.payroll.paidAt)}`
                      : "Pendente"}
                  </strong>
                </span>
                {printingRow.payroll.receiptUrl ? (
                  <a
                    href={printingRow.payroll.receiptUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#7C4A21] underline print:hidden"
                  >
                    Ver comprovante anexo
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>

              <div className="pt-8 text-center text-xs text-[#6D4C41]">
                <div className="mx-auto w-72 border-t border-[#3E2723] pt-1">
                  {printingRow.name}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
