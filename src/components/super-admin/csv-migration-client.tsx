"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import {
  importLegacyCsvAction,
  type CsvImportReport,
} from "@/app/actions/super-admin-actions";

export interface MigrationTenantOption {
  id: string;
  name: string;
  branches: { id: string; name: string }[];
}

interface CsvMigrationClientProps {
  tenants: MigrationTenantOption[];
}

const SAMPLE_CSV_CONTENT = [
  "tutor_nome;tutor_email;tutor_telefone;tutor_cpf;cao_nome;cao_raca;cao_porte;dias_fixos",
  "Mariana Costa;mariana.costa@exemplo.com.br;(11) 99111-1001;123.456.789-00;Pipoca;Spitz Alemão;Pequeno;1,3,5",
  "Mariana Costa;mariana.costa@exemplo.com.br;(11) 99111-1001;123.456.789-00;Paçoca;Dachshund;Pequeno;1,3,5",
  "Rafael Almeida;rafael.almeida@exemplo.com.br;(11) 99222-2002;987.654.321-11;Amora;Golden Retriever;Grande;2,4",
].join("\r\n");

export function CsvMigrationClient({ tenants }: CsvMigrationClientProps) {
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? "");
  const selectedTenant = tenants.find((t) => t.id === tenantId);
  const [branchId, setBranchId] = useState(
    tenants[0]?.branches[0]?.id ?? ""
  );
  const [defaultPassword, setDefaultPassword] = useState("Tutor@2026");
  const [report, setReport] = useState<CsvImportReport | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleTenantChange(nextTenantId: string) {
    setTenantId(nextTenantId);
    const nextTenant = tenants.find((t) => t.id === nextTenantId);
    setBranchId(nextTenant?.branches[0]?.id ?? "");
  }

  function handleDownloadTemplate() {
    const blob = new Blob(["\uFEFF" + SAMPLE_CSV_CONTENT], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-importacao-petflow.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await importLegacyCsvAction(formData);
      setReport(result);
    });
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] px-5 py-8 text-[#3E2723] lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/super-admin"
              className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-[#7C4A21] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar ao Painel Super-Admin
            </Link>
            <h1 className="text-2xl font-semibold text-[#3E2723]">
              Importação de Dados Legados via CSV
            </h1>
            <p className="text-sm text-[#6D4C41]">
              Importe tutores e múltiplos cães agrupados automaticamente pelo e-mail do tutor.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DFD2C0] bg-white px-4 py-2 text-sm font-medium text-[#3E2723] transition hover:bg-[#FAF6F0]"
          >
            <Download className="h-4 w-4 text-[#7C4A21]" />
            Baixar Modelo CSV (;)
          </button>
        </div>

        <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
          <div className="mb-5 rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] p-4 text-xs text-[#6D4C41]">
            <p className="font-semibold text-[#3E2723]">
              Colunas esperadas (separador ponto e vírgula `;`, UTF-8):
            </p>
            <code className="mt-1.5 block overflow-x-auto text-[#7C4A21]">
              tutor_nome;tutor_email;tutor_telefone;tutor_cpf;cao_nome;cao_raca;cao_porte;dias_fixos
            </code>
            <p className="mt-1.5">
              Porte aceita <strong>Pequeno / Médio / Grande</strong> (ou SMALL / MEDIUM / LARGE). Dias fixos usam números de 1 (Seg) a 6 (Sáb), ex: <code>1,3,5</code>.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Creche de destino *
                </label>
                <select
                  name="tenantId"
                  required
                  value={tenantId}
                  onChange={(e) => handleTenantChange(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2.5 text-sm text-[#3E2723]"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Filial de destino *
                </label>
                <select
                  name="branchId"
                  required
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2.5 text-sm text-[#3E2723]"
                >
                  {(selectedTenant?.branches ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Senha inicial dos novos tutores *
                </label>
                <input
                  name="defaultPassword"
                  type="text"
                  required
                  minLength={6}
                  value={defaultPassword}
                  onChange={(e) => setDefaultPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-2 text-sm text-[#3E2723]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-[#6D4C41]">
                  Arquivo CSV (.csv) *
                </label>
                <input
                  name="file"
                  type="file"
                  accept=".csv,text/csv"
                  required
                  className="w-full rounded-xl border border-[#DFD2C0] bg-[#FAF6F0]/60 px-3 py-1.5 text-sm text-[#3E2723] file:mr-3 file:rounded-lg file:border-0 file:bg-[#7C4A21] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isPending || !branchId}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                {isPending ? "Processando planilha..." : "Importar Planilha"}
              </button>
            </div>
          </form>
        </div>

        {report ? (
          <div className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-6 shadow-xs">
            <div className="mb-4 flex items-center gap-2">
              {report.ok ? (
                <CheckCircle2 className="h-5 w-5 text-[#2E6B24]" />
              ) : (
                <FileSpreadsheet className="h-5 w-5 text-[#8E2A20]" />
              )}
              <h2 className="text-base font-semibold text-[#3E2723]">
                {report.message}
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-[#EEF7EA] p-4">
                <p className="text-xs font-medium text-[#2E6B24]">Criados</p>
                <p className="mt-1 text-2xl font-semibold text-[#2E6B24]">
                  {report.created}
                </p>
                <p className="mt-0.5 text-xs text-[#2E6B24]/80">
                  {report.tutorsCreated} tutores • {report.dogsCreated} cães
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF6F0] p-4">
                <p className="text-xs font-medium text-[#7C4A21]">Atualizados</p>
                <p className="mt-1 text-2xl font-semibold text-[#3E2723]">
                  {report.updated}
                </p>
                <p className="mt-0.5 text-xs text-[#6D4C41]">
                  {report.dogsUpdated} cães atualizados
                </p>
              </div>
              <div className="rounded-xl bg-[#FDF3F2] p-4">
                <p className="text-xs font-medium text-[#8E2A20]">Ignorados</p>
                <p className="mt-1 text-2xl font-semibold text-[#8E2A20]">
                  {report.ignored}
                </p>
              </div>
            </div>

            {report.details.length > 0 ? (
              <ul className="mt-4 max-h-48 space-y-1 overflow-y-auto rounded-xl border border-[#EFE6DA] bg-[#FAF6F0] p-3 text-xs text-[#6D4C41]">
                {report.details.map((line, idx) => (
                  <li key={idx}>• {line}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
