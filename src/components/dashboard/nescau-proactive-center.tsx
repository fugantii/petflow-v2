"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bath,
  BookOpen,
  CalendarHeart,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Syringe,
  TrendingUp,
  X,
} from "lucide-react";

export interface NescauInsightSource {
  title: string;
  url: string;
}

export interface NescauInsightDTO {
  id: string;
  category: string;
  severity: string;
  title: string;
  summary: string;
  suggestedMessage: string | null;
  actionType: string;
  dogId: string | null;
  tutorId: string | null;
  sourcesJson: NescauInsightSource[] | null;
  status: string;
  createdAt: string;
  dog?: { id: string; name: string } | null;
  tutor?: { id: string; name: string } | null;
}

interface NescauProactiveCenterProps {
  compact?: boolean;
  canUseMarketRadar?: boolean;
}

const CATEGORY_META: Record<
  string,
  { label: string; icon: typeof Sparkles }
> = {
  BATH_RECURRENCE: { label: "Banho", icon: Bath },
  HOLIDAY_CAMPAIGN: { label: "Feriado", icon: CalendarHeart },
  BEHAVIOR_ALERT: { label: "Diário", icon: AlertTriangle },
  VACCINE_ALERT: { label: "Vacina", icon: Syringe },
  OCCUPANCY_OPPORTUNITY: { label: "Ocupação", icon: TrendingUp },
  MARKET_TREND: { label: "Mercado", icon: Globe },
};

const FILTER_TABS = [
  { key: "ALL", label: "Todos" },
  { key: "BATH_RECURRENCE", label: "Banhos" },
  { key: "HOLIDAY_CAMPAIGN", label: "Feriados" },
  { key: "BEHAVIOR_ALERT", label: "Diário" },
  { key: "VACCINE_ALERT", label: "Vacinas" },
  { key: "OCCUPANCY_OPPORTUNITY", label: "Ocupação" },
  { key: "MARKET_TREND", label: "Mercado" },
] as const;

export function NescauProactiveCenter({
  compact = false,
  canUseMarketRadar = true,
}: NescauProactiveCenterProps) {
  const [insights, setInsights] = useState<NescauInsightDTO[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [runningDaily, setRunningDaily] = useState(false);
  const [runningRadar, setRunningRadar] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editedMessages, setEditedMessages] = useState<Record<string, string>>({});
  const [activeFilter, setActiveFilter] = useState<string>("ALL");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const loadInsights = useCallback(async () => {
    try {
      const res = await fetch("/api/nescau/insights?status=PENDING&limit=30", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        insights?: NescauInsightDTO[];
        pendingCount?: number;
      };
      setInsights(json.insights ?? []);
      const nextCount = json.pendingCount ?? 0;
      setPendingCount(nextCount);
      window.dispatchEvent(
        new CustomEvent("petflow:pending-insights", {
          detail: { count: nextCount },
        })
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInsights();
  }, [loadInsights]);

  async function handleRunDaily() {
    setRunningDaily(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/nescau/insights/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_daily" }),
      });
      const json = (await res.json()) as {
        daily?: { createdCount: number };
        error?: string;
      };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Erro ao atualizar análises da nescAU.",
        });
      } else {
        const created = json.daily?.createdCount ?? 0;
        setFeedback({
          type: "success",
          text:
            created > 0
              ? `Análise concluída: ${created} nova(s) oportunidade(s)/alerta(s) encontrada(s)!`
              : "Tudo em dia! Nenhum novo alerta pendente no momento.",
        });
        await loadInsights();
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao executar análise diária.",
      });
    } finally {
      setRunningDaily(false);
    }
  }

  async function handleRunMarketRadar() {
    setRunningRadar(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/nescau/insights/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_market_radar" }),
      });
      const json = (await res.json()) as {
        marketRadar?: {
          status: string;
          reason?: string;
          retryAfterMinutes?: number;
        };
        error?: string;
      };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Erro ao consultar Radar de Mercado.",
        });
      } else if (json.marketRadar?.reason === "cooldown") {
        setFeedback({
          type: "info",
          text: `Radar de Mercado atualizado recentemente. Aguarde ${json.marketRadar.retryAfterMinutes ?? 60} min para nova busca.`,
        });
      } else {
        setFeedback({
          type: "success",
          text: "Radar de Mercado atualizado com tendências reais!",
        });
        await loadInsights();
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao buscar Radar de Mercado.",
      });
    } finally {
      setRunningRadar(false);
    }
  }

  async function handleAction(
    id: string,
    action: "send_message" | "mark_sent" | "dismiss",
    customMessage?: string
  ) {
    setActingId(id);
    setFeedback(null);
    try {
      const endpoint =
        action === "dismiss"
          ? `/api/nescau/insights/${id}/dismiss`
          : `/api/nescau/insights/${id}/send`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body:
          action === "dismiss"
            ? JSON.stringify({})
            : JSON.stringify({
                mode: action === "send_message" ? "portal" : "mark_sent",
                ...(customMessage ? { customMessage } : {}),
              }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Não foi possível concluir a ação.",
        });
        return;
      }
      setInsights((prev) => prev.filter((item) => item.id !== id));
      setPendingCount((prev) => {
        const nextCount = Math.max(0, prev - 1);
        window.dispatchEvent(
          new CustomEvent("petflow:pending-insights", {
            detail: { count: nextCount },
          })
        );
        return nextCount;
      });
      if (action === "send_message") {
        setFeedback({
          type: "success",
          text: "Mensagem enviada para o tutor no Portal!",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao atualizar insight.",
      });
    } finally {
      setActingId(null);
    }
  }

  async function handleCopyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível copiar o texto automaticamente.",
      });
    }
  }

  const filteredInsights =
    activeFilter === "ALL"
      ? insights
      : insights.filter((i) => i.category === activeFilter);
  const visibleInsights = compact
    ? filteredInsights.slice(0, 4)
    : filteredInsights;

  return (
    <section
      id="nescau-proativa"
      className="rounded-2xl border border-[#E6D9C8] bg-[#FFFFFF] p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FAF6F0] text-[#7C4A21]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-[#3E2723]">
                {compact
                  ? "Central Proativa da nescAU"
                  : "Central Proativa da nescAU (Análise Diária às 8h & Radar de Mercado)"}
              </h3>
              {pendingCount > 0 ? (
                <span className="rounded-full bg-[#7C4A21] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  {pendingCount} pendente{pendingCount === 1 ? "" : "s"}
                </span>
              ) : null}
            </div>
            <p className="text-xs text-[#6D4C41]">
              Sugestões diárias de banhos, feriados, diário, vacinas e radar
              semanal de mercado.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunDaily}
            disabled={runningDaily || runningRadar}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D9C8] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:border-[#7C4A21] disabled:opacity-60"
          >
            {runningDaily ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7C4A21]" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 text-[#7C4A21]" />
            )}
            Rodar Análise Agora
          </button>

          {!compact ? (
            canUseMarketRadar ? (
              <button
                type="button"
                onClick={handleRunMarketRadar}
                disabled={runningDaily || runningRadar}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#663B19] disabled:opacity-60"
              >
                {runningRadar ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Globe className="h-3.5 w-3.5" />
                )}
                Atualizar Radar de Mercado (Google)
              </button>
            ) : null
          ) : (
            <Link
              href="/dashboard/inteligencia#nescau-proativa"
              className="text-xs font-semibold text-[#7C4A21] hover:underline"
            >
              Abrir Central completa →
            </Link>
          )}
        </div>
      </div>

      {!compact ? (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveFilter(tab.key)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                activeFilter === tab.key
                  ? "bg-[#7C4A21] text-white"
                  : "border border-[#E6D9C8] bg-[#FAF6F0]/70 text-[#6D4C41] hover:border-[#7C4A21]/50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      ) : null}

      {feedback ? (
        <div
          className={`mt-3 rounded-xl border px-3.5 py-2 text-xs font-medium ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : feedback.type === "info"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {loading ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-[#6D4C41]">
          <Loader2 className="h-4 w-4 animate-spin text-[#7C4A21]" />
          Carregando insights da nescAU...
        </div>
      ) : visibleInsights.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#E6D9C8] bg-[#FAF6F0]/50 p-4 text-center text-xs text-[#6D4C41]">
          Nenhum insight pendente nesta visualização. Clique em{" "}
          <strong>Rodar Análise Agora</strong> para verificar novas oportunidades
          da unidade.
        </div>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {visibleInsights.map((item) => {
            const meta = CATEGORY_META[item.category] ?? {
              label: item.category,
              icon: Sparkles,
            };
            const Icon = meta.icon;
            const sources = Array.isArray(item.sourcesJson)
              ? item.sourcesJson
              : [];
            const isBusy = actingId === item.id;
            const currentMessage =
              editedMessages[item.id] ?? item.suggestedMessage ?? "";

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[#E6D9C8] bg-[#FAF6F0]/55 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#7C4A21] border border-[#E6D9C8]">
                        <Icon className="h-3 w-3" />
                        {meta.label}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          item.severity === "ATTENTION"
                            ? "bg-amber-100 text-amber-900"
                            : item.severity === "INFO"
                              ? "bg-stone-200 text-[#3E2723]"
                              : "bg-[#7C4A21]/15 text-[#7C4A21]"
                        }`}
                      >
                        {item.severity === "ATTENTION"
                          ? "Atenção"
                          : item.severity === "INFO"
                            ? "Mercado"
                            : "Oportunidade"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAction(item.id, "dismiss")}
                      disabled={isBusy}
                      title="Dispensar alerta"
                      className="rounded-lg p-1 text-[#6D4C41] transition hover:bg-white hover:text-[#3E2723] disabled:opacity-50"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <h4 className="mt-2 text-sm font-semibold text-[#3E2723]">
                    {item.title}
                  </h4>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#6D4C41]">
                    {item.summary}
                  </p>

                  {item.suggestedMessage !== null ? (
                    <textarea
                      value={currentMessage}
                      onChange={(e) =>
                        setEditedMessages((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      rows={3}
                      aria-label={`Mensagem sugerida para ${item.title}`}
                      className="mt-2.5 w-full resize-y rounded-lg border border-[#E6D9C8] bg-white p-2.5 text-xs leading-relaxed text-[#3E2723] focus:border-[#7C4A21] focus:outline-none"
                    />
                  ) : null}

                  {sources.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {sources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-[#E6D9C8] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#7C4A21] hover:border-[#7C4A21]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span className="max-w-[160px] truncate">
                            {src.title}
                          </span>
                        </a>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-[#E6D9C8]/70">
                  {item.actionType === "SEND_TUTOR_MESSAGE" &&
                  item.tutorId &&
                  currentMessage.trim().length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleAction(item.id, "send_message", currentMessage)
                      }
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#663B19] disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Enviar no Portal do Tutor
                    </button>
                  ) : null}

                  {currentMessage.trim().length > 0 ? (
                    <button
                      type="button"
                      onClick={() => handleCopyText(item.id, currentMessage)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6D9C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:border-[#7C4A21]"
                    >
                      {copiedId === item.id ? (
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
                  ) : null}

                  {item.actionType === "OPEN_DIARY" ? (
                    <Link
                      href="/dashboard/diario"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C4A21] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#663B19]"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Abrir Diário
                    </Link>
                  ) : null}

                  {item.category === "BATH_RECURRENCE" ? (
                    <Link
                      href="/dashboard/banhos"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6D9C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3E2723] transition hover:border-[#7C4A21]"
                    >
                      <Bath className="h-3.5 w-3.5 text-[#7C4A21]" />
                      Agendar Banho
                    </Link>
                  ) : null}

                  {item.actionType === "COPY_CAMPAIGN" ||
                  item.actionType === "MARKET_LINKS" ||
                  item.actionType === "OPEN_DIARY" ? (
                    <button
                      type="button"
                      onClick={() => handleAction(item.id, "mark_sent")}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#6D4C41] hover:bg-white hover:text-[#3E2723]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Concluir
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => handleAction(item.id, "dismiss")}
                    disabled={isBusy}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#6D4C41] hover:bg-white hover:text-[#3E2723] disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Dispensar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
