"use client";

import { useState } from "react";
import {
  BarChart3,
  Cake,
  CalendarDays,
  Check,
  Clock,
  Copy,
  Loader2,
  Send,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type {
  BranchIntelligencePayload,
  HolidayRadarItem,
  MonthlyBirthdayDog,
} from "@/lib/analytics";
import { NescauProactiveCenter } from "@/components/dashboard/nescau-proactive-center";

interface InteligenciaClientProps {
  initialData: BranchIntelligencePayload;
  tenantName: string;
  canViewProactiveCenter?: boolean;
  canUseExecutiveAnalysis?: boolean;
  canUseMarketRadar?: boolean;
}

const MONTH_OPTIONS = [
  { value: 1, label: "Janeiro" },
  { value: 2, label: "Fevereiro" },
  { value: 3, label: "Março" },
  { value: 4, label: "Abril" },
  { value: 5, label: "Maio" },
  { value: 6, label: "Junho" },
  { value: 7, label: "Julho" },
  { value: 8, label: "Agosto" },
  { value: 9, label: "Setembro" },
  { value: 10, label: "Outubro" },
  { value: 11, label: "Novembro" },
  { value: 12, label: "Dezembro" },
] as const;

const WEEKDAY_FILTER_OPTIONS = [
  { value: "all" as const, label: "Todos os dias" },
  { value: 1 as const, label: "Seg" },
  { value: 2 as const, label: "Ter" },
  { value: 3 as const, label: "Qua" },
  { value: 4 as const, label: "Qui" },
  { value: 5 as const, label: "Sex" },
  { value: 6 as const, label: "Sáb" },
  { value: 0 as const, label: "Dom" },
];

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function formatBRL(value: number): string {
  return brlFormatter.format(Number.isFinite(value) ? value : 0);
}

export function InteligenciaClient({
  initialData,
  tenantName,
  canViewProactiveCenter = false,
  canUseExecutiveAnalysis = false,
  canUseMarketRadar = false,
}: InteligenciaClientProps) {
  const [data] = useState<BranchIntelligencePayload>(initialData);

  // Executive AI analysis
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisText, setAnalysisText] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Flow weekday filter
  const [selectedWeekday, setSelectedWeekday] = useState<
    "all" | 0 | 1 | 2 | 3 | 4 | 5 | 6
  >("all");

  // Holidays tab & custom date lookup
  const [holidayTab, setHolidayTab] = useState<"upcoming" | "past">("upcoming");
  const [customDate, setCustomDate] = useState("");
  const [customRadar, setCustomRadar] = useState<HolidayRadarItem | null>(null);
  const [customLoading, setCustomLoading] = useState(false);

  // Birthdays month selector & actions
  const [birthdayMonth, setBirthdayMonth] = useState<number>(
    initialData.birthdayMonth
  );
  const [birthdays, setBirthdays] = useState<MonthlyBirthdayDog[]>(
    initialData.birthdays
  );
  const [birthdaysLoading, setBirthdaysLoading] = useState(false);
  const [sendingDogId, setSendingDogId] = useState<string | null>(null);
  const [copiedDogId, setCopiedDogId] = useState<string | null>(null);
  const [birthdayFeedback, setBirthdayFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleRequestExecutiveAnalysis() {
    setAnalysisLoading(true);
    setAnalysisError(null);
    try {
      const res = await fetch("/api/inteligencia/executive-analysis", {
        method: "POST",
      });
      const json = (await res.json()) as { analysis?: string; error?: string };
      if (!res.ok || !json.analysis) {
        setAnalysisError(
          json.error ?? "Não foi possível gerar a análise executiva."
        );
      } else {
        setAnalysisText(json.analysis);
      }
    } catch {
      setAnalysisError("Erro de conexão ao consultar a nescAU.");
    } finally {
      setAnalysisLoading(false);
    }
  }

  async function handleCustomDateSearch(dateValue: string) {
    setCustomDate(dateValue);
    if (!dateValue || !/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
      setCustomRadar(null);
      return;
    }
    setCustomLoading(true);
    try {
      const res = await fetch(
        `/api/inteligencia?customDate=${encodeURIComponent(dateValue)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          customDateRadar?: HolidayRadarItem;
        };
        setCustomRadar(json.customDateRadar ?? null);
      }
    } finally {
      setCustomLoading(false);
    }
  }

  async function handleBirthdayMonthChange(month: number) {
    setBirthdayMonth(month);
    setBirthdaysLoading(true);
    setBirthdayFeedback(null);
    try {
      const res = await fetch(
        `/api/inteligencia?onlyBirthdays=1&month=${month}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as { birthdays?: MonthlyBirthdayDog[] };
        setBirthdays(json.birthdays ?? []);
      }
    } finally {
      setBirthdaysLoading(false);
    }
  }

  async function handleSendBirthdayGreeting(dog: MonthlyBirthdayDog) {
    setSendingDogId(dog.dogId);
    setBirthdayFeedback(null);
    try {
      const res = await fetch(
        `/api/dogs/${encodeURIComponent(dog.dogId)}/birthday-greeting`,
        { method: "POST" }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setBirthdayFeedback({
          type: "error",
          text: json.error ?? "Falha ao enviar parabéns.",
        });
      } else {
        setBirthdays((prev) =>
          prev.map((b) =>
            b.dogId === dog.dogId ? { ...b, alreadyGreetedThisYear: true } : b
          )
        );
        setBirthdayFeedback({
          type: "success",
          text: json.message ?? `Parabéns enviado para ${dog.dogName}!`,
        });
      }
    } catch {
      setBirthdayFeedback({
        type: "error",
        text: "Erro de conexão ao enviar parabéns.",
      });
    } finally {
      setSendingDogId(null);
    }
  }

  async function handleCopyWhatsapp(dog: MonthlyBirthdayDog) {
    const ageText =
      dog.turningAge > 0
        ? ` pelos ${dog.turningAge} ${dog.turningAge === 1 ? "ano" : "anos"}`
        : "";
    const text = `🎉 Hoje é dia de festa na ${tenantName}! Parabéns${ageText} do(a) ${dog.dogName}! 🐾🎂`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDogId(dog.dogId);
      setTimeout(() => {
        setCopiedDogId((curr) => (curr === dog.dogId ? null : curr));
      }, 2200);
    } catch {
      setBirthdayFeedback({
        type: "error",
        text: "Não foi possível copiar para a área de transferência.",
      });
    }
  }

  const financial = data.financial;
  const maxEvoVal = financial
    ? Math.max(
        1,
        ...financial.evolution6Months.flatMap((m) => [m.revenue, m.expenses])
      )
    : 1;

  const activeHourlyBuckets =
    selectedWeekday === "all"
      ? data.flow.hourlyAll
      : data.flow.hourlyByWeekday[selectedWeekday] ?? data.flow.hourlyAll;

  const activePeakCheckIn =
    selectedWeekday === "all"
      ? data.flow.peakCheckInAll
      : data.flow.peakByWeekday[selectedWeekday]?.peakCheckIn ?? null;

  const activePeakCheckOut =
    selectedWeekday === "all"
      ? data.flow.peakCheckOutAll
      : data.flow.peakByWeekday[selectedWeekday]?.peakCheckOut ?? null;

  const maxHourlyCount = Math.max(
    1,
    ...activeHourlyBuckets.flatMap((b) => [b.checkIns, b.checkOuts])
  );

  const maxWeekdayAvg = Math.max(
    1,
    ...data.flow.weekdays.map((w) => w.averageDogs)
  );

  const filteredHolidays = data.holidays.filter((h) =>
    holidayTab === "upcoming" ? !h.isPast : h.isPast
  );

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8DDD0] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[#3E2723]">
              Painel de Inteligência — {data.branchName}
            </h2>
            <p className="text-xs text-[#6D4C41]">
              Indicadores em tempo real (fuso America/Sao_Paulo) • Capacidade:{" "}
              {data.daycareCapacity} creche / {data.hotelCapacity} hotel
            </p>
          </div>
        </div>
      </div>

      {/* Central Proativa da nescAU */}
      {canViewProactiveCenter ? (
        <NescauProactiveCenter canUseMarketRadar={canUseMarketRadar} />
      ) : null}

      {/* SEÇÃO 1 — RESUMO FINANCEIRO & EVOLUÇÃO (Exclusivo Admin / Gerente) */}
      {financial ? (
        <section className="space-y-4 rounded-2xl border border-[#E8DDD0] bg-[#FFFFFF] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
                <Wallet className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#3E2723]">
                  Resumo Financeiro & Evolução ({financial.referenceMonth})
                </h3>
                <p className="text-xs text-[#6D4C41]">
                  Visão gerencial exclusiva da administração
                </p>
              </div>
            </div>

            {canUseExecutiveAnalysis ? (
              <button
                type="button"
                onClick={handleRequestExecutiveAnalysis}
                disabled={analysisLoading}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#7C4A21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-60"
              >
                {analysisLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Pedir Análise Executiva à nescAU
              </button>
            ) : null}
          </div>

          {analysisError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {analysisError}
            </div>
          ) : null}

          {analysisText ? (
            <div className="rounded-2xl border border-[#DFD2C0] bg-[#FAF6F0] p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#7C4A21]">
                <Sparkles className="h-3.5 w-3.5" />
                Insights Executivos da nescAU
              </div>
              <div className="whitespace-pre-line text-sm leading-relaxed text-[#3E2723]">
                {analysisText}
              </div>
            </div>
          ) : null}

          {/* KPIs */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 p-4">
              <p className="text-xs font-medium text-[#6D4C41]">
                Receita Recebida
              </p>
              <p className="mt-1 text-xl font-bold text-[#3E2723]">
                {formatBRL(financial.receivedRevenue)}
              </p>
              <p className="mt-1 text-[11px] text-[#6D4C41]">
                Prevista: {formatBRL(financial.expectedRevenue)}
              </p>
            </div>

            <div className="rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 p-4">
              <p className="text-xs font-medium text-[#6D4C41]">
                Em Aberto / Inadimplência
              </p>
              <p className="mt-1 text-xl font-bold text-amber-800">
                {formatBRL(financial.openAmount)}
              </p>
              <p className="mt-1 text-[11px] text-[#6D4C41]">
                {financial.delinquencyRate}% sobre o faturado
              </p>
            </div>

            <div className="rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 p-4">
              <p className="text-xs font-medium text-[#6D4C41]">
                Despesas + Folha Paga
              </p>
              <p className="mt-1 text-xl font-bold text-[#3E2723]">
                {formatBRL(financial.totalOutflows)}
              </p>
              <p className="mt-1 text-[11px] text-[#6D4C41]">
                Desp: {formatBRL(financial.expensesTotal)} • Folha:{" "}
                {formatBRL(financial.payrollTotal)}
              </p>
            </div>

            <div className="rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 p-4">
              <p className="text-xs font-medium text-[#6D4C41]">
                Saldo / Lucro Líquido
              </p>
              <p
                className={`mt-1 text-xl font-bold ${
                  financial.netProfit >= 0 ? "text-emerald-800" : "text-red-700"
                }`}
              >
                {formatBRL(financial.netProfit)}
              </p>
              <p className="mt-1 text-[11px] text-[#6D4C41]">
                Caixa realizado no mês
              </p>
            </div>

            <div className="rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/60 p-4">
              <p className="text-xs font-medium text-[#6D4C41]">
                Ticket Médio / Cão Ativo
              </p>
              <p className="mt-1 text-xl font-bold text-[#7C4A21]">
                {formatBRL(financial.averageTicket)}
              </p>
              <p className="mt-1 text-[11px] text-[#6D4C41]">
                {financial.activeDogsCount} cães ativos na filial
              </p>
            </div>
          </div>

          {/* Gráfico 6 meses + Composição */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-xl border border-[#E8DDD0] bg-white p-4 lg:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#3E2723]">
                  Evolução dos Últimos 6 Meses (Receita × Despesas)
                </h4>
                <div className="flex items-center gap-3 text-[11px] text-[#6D4C41]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#7C4A21]" />
                    Receita Paga
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#D7B899]" />
                    Despesas + Folha
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-6 items-end gap-3 pt-4">
                {financial.evolution6Months.map((item) => {
                  const revH = Math.max(
                    4,
                    Math.round((item.revenue / maxEvoVal) * 120)
                  );
                  const expH = Math.max(
                    4,
                    Math.round((item.expenses / maxEvoVal) * 120)
                  );
                  return (
                    <div
                      key={item.referenceMonth}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <div className="flex h-32 items-end gap-1.5">
                        <div
                          title={`Receita: ${formatBRL(item.revenue)}`}
                          style={{ height: `${revH}px` }}
                          className="w-4 rounded-t-md bg-[#7C4A21] transition-all sm:w-5"
                        />
                        <div
                          title={`Despesas: ${formatBRL(item.expenses)}`}
                          style={{ height: `${expH}px` }}
                          className="w-4 rounded-t-md bg-[#D7B899] transition-all sm:w-5"
                        />
                      </div>
                      <span className="text-[11px] font-medium text-[#3E2723]">
                        {item.monthLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#E8DDD0] bg-white p-4">
              <h4 className="mb-3 text-sm font-semibold text-[#3E2723]">
                Composição da Receita ({financial.referenceMonth})
              </h4>
              <div className="space-y-3">
                {financial.composition.map((comp) => (
                  <div key={comp.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#3E2723]">
                        {comp.label}
                      </span>
                      <span className="text-[#6D4C41]">
                        {formatBRL(comp.amount)} ({comp.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#FAF6F0]">
                      <div
                        style={{ width: `${Math.min(100, comp.percentage)}%` }}
                        className="h-full rounded-full bg-[#7C4A21]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* SEÇÃO 2 — FLUXO POR DIA DA SEMANA E HORÁRIOS DE PICO */}
      <section className="space-y-4 rounded-2xl border border-[#E8DDD0] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#3E2723]">
                Fluxo por Dia da Semana & Horários de Pico (Últimos{" "}
                {data.flow.periodDays} dias)
              </h3>
              <p className="text-xs text-[#6D4C41]">
                Ocupação média frente à capacidade da creche (
                {data.flow.daycareCapacity} vagas)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {data.flow.busiestWeekday ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <TrendingUp className="h-3.5 w-3.5" />
                Pico: {data.flow.busiestWeekday.label} (
                {data.flow.busiestWeekday.averageDogs} cães)
              </span>
            ) : null}
            {data.flow.quietestWeekday ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                <TrendingDown className="h-3.5 w-3.5" />
                Mais ocioso: {data.flow.quietestWeekday.label} (
                {data.flow.quietestWeekday.averageDogs} cães)
              </span>
            ) : null}
          </div>
        </div>

        {/* Ocupação média por dia da semana */}
        <div className="grid grid-cols-7 gap-2 rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/40 p-4">
          {data.flow.weekdays.map((wd) => {
            const barH = Math.max(
              6,
              Math.round((wd.averageDogs / maxWeekdayAvg) * 100)
            );
            const isBusiest =
              data.flow.busiestWeekday?.weekdayIndex === wd.weekdayIndex;
            const isQuietest =
              data.flow.quietestWeekday?.weekdayIndex === wd.weekdayIndex;
            return (
              <div
                key={wd.weekdayIndex}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="text-[11px] font-semibold text-[#3E2723]">
                  {wd.averageDogs}
                </span>
                <div className="flex h-28 w-full max-w-[40px] items-end justify-center rounded-lg bg-white/80 p-1">
                  <div
                    style={{ height: `${barH}%` }}
                    className={`w-full rounded-md transition-all ${
                      isBusiest
                        ? "bg-[#7C4A21]"
                        : isQuietest
                          ? "bg-[#D7B899]"
                          : "bg-[#A8764B]"
                    }`}
                    title={`${wd.label}: média ${wd.averageDogs} cães (${wd.occupancyPercent}% ocupação, ${wd.totalAccumulated} presenças)`}
                  />
                </div>
                <span className="text-xs font-semibold text-[#3E2723]">
                  {wd.shortLabel}
                </span>
                <span className="text-[10px] text-[#6D4C41]">
                  {wd.occupancyPercent}%
                </span>
              </div>
            );
          })}
        </div>

        {/* Filtro e mapa de horários de pico */}
        <div className="space-y-3 rounded-xl border border-[#E8DDD0] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-[#3E2723]">
                Mapa de Horários de Pico (Check-in vs. Check-out)
              </h4>
              <div className="mt-1 flex flex-wrap gap-3 text-xs text-[#6D4C41]">
                <span>
                  Pico de Entrada:{" "}
                  <strong className="text-[#7C4A21]">
                    {activePeakCheckIn
                      ? `${activePeakCheckIn.label} (${activePeakCheckIn.checkIns})`
                      : "Sem registros"}
                  </strong>
                </span>
                <span>
                  Pico de Saída:{" "}
                  <strong className="text-[#3E2723]">
                    {activePeakCheckOut
                      ? `${activePeakCheckOut.label} (${activePeakCheckOut.checkOuts})`
                      : "Sem registros"}
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_FILTER_OPTIONS.map((opt) => {
                const active = selectedWeekday === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setSelectedWeekday(opt.value)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? "bg-[#7C4A21] text-white"
                        : "border border-[#E8DDD0] bg-[#FAF6F0] text-[#3E2723] hover:bg-[#EFE6DA]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {activeHourlyBuckets.map((bucket) => {
              const inW = Math.round((bucket.checkIns / maxHourlyCount) * 100);
              const outW = Math.round((bucket.checkOuts / maxHourlyCount) * 100);
              return (
                <div
                  key={bucket.key}
                  className="rounded-lg border border-[#EFE6DA] bg-[#FAF6F0]/40 px-3 py-2"
                >
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[#3E2723]">
                    <span>{bucket.label}</span>
                    <span className="text-[11px] font-normal text-[#6D4C41]">
                      In: {bucket.checkIns} • Out: {bucket.checkOuts}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
                      <div
                        style={{ width: `${inW}%` }}
                        className="h-full rounded-full bg-[#7C4A21]"
                      />
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
                      <div
                        style={{ width: `${outW}%` }}
                        className="h-full rounded-full bg-[#C49A6C]"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SEÇÃO 3 — RADAR DE FERIADOS */}
      <section className="space-y-4 rounded-2xl border border-[#E8DDD0] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
              <CalendarDays className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#3E2723]">
                Radar de Feriados (Lotação & Histórico)
              </h3>
              <p className="text-xs text-[#6D4C41]">
                Feriados Nacionais e de São Paulo (2026–2027) + consulta livre
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHolidayTab("upcoming")}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                holidayTab === "upcoming"
                  ? "bg-[#7C4A21] text-white"
                  : "border border-[#E8DDD0] bg-[#FAF6F0] text-[#3E2723]"
              }`}
            >
              Próximos Feriados
            </button>
            <button
              type="button"
              onClick={() => setHolidayTab("past")}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                holidayTab === "past"
                  ? "bg-[#7C4A21] text-white"
                  : "border border-[#E8DDD0] bg-[#FAF6F0] text-[#3E2723]"
              }`}
            >
              Feriados Anteriores
            </button>
            <div className="flex items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-2.5 py-1">
              <span className="text-[11px] font-medium text-[#6D4C41]">
                Consultar data:
              </span>
              <input
                type="date"
                value={customDate}
                onChange={(e) => handleCustomDateSearch(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#3E2723] outline-none"
              />
            </div>
          </div>
        </div>

        {customLoading ? (
          <div className="flex items-center gap-2 rounded-xl border border-[#E8DDD0] bg-[#FAF6F0] p-3 text-xs text-[#6D4C41]">
            <Loader2 className="h-4 w-4 animate-spin text-[#7C4A21]" />
            Consultando ocupação para {customDate}...
          </div>
        ) : customRadar ? (
          <div className="rounded-xl border-2 border-[#7C4A21]/40 bg-[#FAF6F0] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase text-[#7C4A21]">
                  Consulta de Data Específica
                </p>
                <p className="text-sm font-bold text-[#3E2723]">
                  {customRadar.brDate} ({customRadar.weekdayLabel})
                </p>
              </div>
              <span className="rounded-full bg-[#7C4A21] px-3 py-1 text-xs font-semibold text-white">
                {customRadar.badge}
              </span>
            </div>
            <p className="mt-2 text-xs text-[#6D4C41]">
              Hotel: <strong>{customRadar.hotelCount}</strong> cão(ães) • Creche:{" "}
              <strong>{customRadar.daycareCount}</strong> cão(ães) • Vagas livres
              no hotel: <strong>{customRadar.availableHotelSpots}</strong> (
              {customRadar.occupancyPercent}% ocupado)
            </p>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredHolidays.map((h) => (
            <div
              key={h.date}
              className="rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/40 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#7C4A21]">
                    {h.brDate} ({h.weekdayLabel}) • {h.scope}
                  </p>
                  <h4 className="text-sm font-bold text-[#3E2723]">{h.name}</h4>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    h.badge === "Lotação Alta"
                      ? "bg-red-100 text-red-800"
                      : h.badge === "Disponível"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-[#EFE6DA] text-[#6D4C41]"
                  }`}
                >
                  {h.badge}
                </span>
              </div>

              <div className="mt-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#6D4C41]">
                  <span>
                    Hotel: <strong className="text-[#3E2723]">{h.hotelCount}</strong>{" "}
                    • Creche:{" "}
                    <strong className="text-[#3E2723]">{h.daycareCount}</strong>
                  </span>
                  {!h.isPast ? (
                    <span>
                      {h.availableHotelSpots} vagas ({h.occupancyPercent}%)
                    </span>
                  ) : (
                    <span>Total: {h.totalCount}</span>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                  <div
                    style={{ width: `${Math.min(100, h.occupancyPercent)}%` }}
                    className={`h-full rounded-full ${
                      h.occupancyPercent >= 80 ? "bg-red-600" : "bg-[#7C4A21]"
                    }`}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SEÇÃO 4 — ANIVERSARIANTES DO MÊS */}
      <section className="space-y-4 rounded-2xl border border-[#E8DDD0] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
              <Cake className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#3E2723]">
                Aniversariantes do Mês
              </h3>
              <p className="text-xs text-[#6D4C41]">
                Envie parabéns no Portal do Tutor ou copie mensagem pronta para
                WhatsApp
              </p>
            </div>
          </div>

          <select
            value={birthdayMonth}
            onChange={(e) => handleBirthdayMonthChange(Number(e.target.value))}
            className="rounded-xl border border-[#DFD2C0] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#3E2723]"
          >
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {birthdayFeedback ? (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              birthdayFeedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {birthdayFeedback.text}
          </div>
        ) : null}

        {birthdaysLoading ? (
          <div className="flex items-center gap-2 py-6 text-xs text-[#6D4C41]">
            <Loader2 className="h-4 w-4 animate-spin text-[#7C4A21]" />
            Carregando aniversariantes...
          </div>
        ) : birthdays.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DFD2C0] bg-[#FAF6F0]/50 p-6 text-center text-sm text-[#6D4C41]">
            Nenhum cão ativo com aniversário cadastrado neste mês.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {birthdays.map((dog) => (
              <div
                key={dog.dogId}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#E8DDD0] bg-[#FAF6F0]/40 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#3E2723]">
                        {dog.dogName}
                      </span>
                      {dog.isToday ? (
                        <span className="rounded-full bg-[#7C4A21] px-2.5 py-0.5 text-[11px] font-bold text-white">
                          É hoje!
                        </span>
                      ) : dog.isUpcoming7Days && dog.daysUntil > 0 ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          Em {dog.daysUntil}{" "}
                          {dog.daysUntil === 1 ? "dia" : "dias"}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-[#6D4C41]">
                      {dog.breed} • Dia{" "}
                      {String(dog.dayOfMonth).padStart(2, "0")}/
                      {String(dog.month).padStart(2, "0")} • Completa{" "}
                      <strong>
                        {dog.turningAge}{" "}
                        {dog.turningAge === 1 ? "ano" : "anos"}
                      </strong>
                    </p>
                    {dog.tutorName ? (
                      <p className="mt-0.5 text-[11px] text-[#6D4C41]">
                        Tutor: {dog.tutorName}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {dog.alreadyGreetedThisYear ? (
                    <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                      <Check className="h-3.5 w-3.5" />
                      Parabéns enviado ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendBirthdayGreeting(dog)}
                      disabled={sendingDogId === dog.dogId || !dog.tutorId}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#653B19] disabled:opacity-50"
                    >
                      {sendingDogId === dog.dogId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Enviar Parabéns no Portal
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCopyWhatsapp(dog)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DFD2C0] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:bg-[#FAF6F0]"
                  >
                    {copiedDogId === dog.dogId ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#7C4A21]" />
                        Copiar p/ WhatsApp
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
