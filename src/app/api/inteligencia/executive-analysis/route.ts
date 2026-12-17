import { NextResponse } from "next/server";
import {
  getNescauExecutiveSummary,
  type NescauExecutiveSummary,
} from "@/lib/analytics";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import {
  getTenantNescauFlags,
  resolveNescauAccess,
} from "@/lib/nescau-features";
import { canManageFinancialAndHR } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function buildDeterministicExecutiveAnalysis(
  summary: NescauExecutiveSummary
): string {
  const f = summary.financial;
  const margin =
    f.receivedRevenue > 0
      ? Math.round((f.netProfit / f.receivedRevenue) * 100)
      : 0;

  const insights: string[] = [];

  if (f.netProfit >= 0) {
    insights.push(
      `• Saúde Financeira & Margem: A filial recebeu ${brlFormatter.format(f.receivedRevenue)} de ${brlFormatter.format(f.expectedRevenue)} previstos, com saldo líquido positivo de ${brlFormatter.format(f.netProfit)} (margem de ${margin}%) e ticket médio de ${brlFormatter.format(f.averageTicket)} por cão ativo.`
    );
  } else {
    insights.push(
      `• Atenção ao Fluxo de Caixa: As saídas pagas (${brlFormatter.format(f.totalOutflows)}) superam a receita recebida (${brlFormatter.format(f.receivedRevenue)}), gerando saldo negativo de ${brlFormatter.format(f.netProfit)}. Priorize a cobrança dos ${brlFormatter.format(f.openAmount)} em aberto.`
    );
  }

  if (f.delinquencyRate > 15) {
    insights.push(
      `• Risco de Inadimplência (${f.delinquencyRate}%): Há ${brlFormatter.format(f.openAmount)} em aberto neste mês. Vale acionar lembretes amigáveis via Portal do Tutor para acelerar o caixa antes do fechamento.`
    );
  } else {
    insights.push(
      `• Inadimplência Controlada (${f.delinquencyRate}%): Apenas ${brlFormatter.format(f.openAmount)} seguem em aberto, mantendo boa previsibilidade na composição (${f.compositionText}).`
    );
  }

  insights.push(
    `• Oportunidade de Ocupação: O pico semanal ocorre em ${summary.flow.busiestWeekday}, enquanto ${summary.flow.quietestWeekday} concentra maior ociosidade — ideal para campanhas de reposição, diárias avulsas ou pacotes promocionais.`
  );

  if (summary.upcomingHolidays.length > 0) {
    const nextH = summary.upcomingHolidays[0];
    insights.push(
      `• Radar de Feriados & Picos: O próximo feriado (${nextH.name} em ${nextH.brDate}) está com ${nextH.hotelReserved}/${nextH.hotelCapacity} vagas de hotel (${nextH.occupancyPercent}%). Nos dias úteis, reforce a equipe de portaria nos picos de entrada (${summary.flow.peakCheckInHour}) e saída (${summary.flow.peakCheckOutHour}).`
    );
  }

  return insights.join("\n");
}

export async function POST() {
  try {
    const ctx = await resolveAuthContextOrNull();
    if (!ctx) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (!canManageFinancialAndHR(ctx)) {
      return NextResponse.json(
        { error: "Análise executiva restrita à administração e gerência." },
        { status: 403 }
      );
    }

    if (!ctx.tenantId || !ctx.branchId) {
      return NextResponse.json(
        { error: "Nenhuma filial ativa selecionada." },
        { status: 400 }
      );
    }

    const nescauFlags = await getTenantNescauFlags(ctx.tenantId);
    const nescauAccess = resolveNescauAccess(nescauFlags, ctx);
    if (!nescauAccess.canUseFinancial) {
      return NextResponse.json(
        { error: "O módulo de Análise Financeira Executiva da nescAU não está habilitado para esta unidade." },
        { status: 403 }
      );
    }

    const summary = await getNescauExecutiveSummary(ctx.tenantId, ctx.branchId);
    if (!summary) {
      return NextResponse.json(
        { error: "Filial não encontrada." },
        { status: 404 }
      );
    }

    const apiKey =
      process.env.GEMINI_API_KEY?.trim() ||
      process.env.GOOGLE_AI_API_KEY?.trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          analysis: buildDeterministicExecutiveAnalysis(summary),
          engine: "fallback",
        },
        { status: 200 }
      );
    }

    const promptPayload = `Analise os indicadores agregados e 100% anonimizados da filial "${summary.branchName}" (${summary.currentMonth}) e entregue EXATAMENTE 4 insights práticos e objetivos em tópicos (bullet points com "•") em Português do Brasil:
1) Margem e saúde financeira do mês;
2) Risco de inadimplência e receita em aberto;
3) Melhor dia da semana para campanha de ocupação/reposições e reforço nos horários de pico;
4) Oportunidade comercial nos próximos feriados ou aniversariantes do mês.

DADOS AGREGADOS (SEM DADOS PESSOAIS):
- Receita prevista: ${brlFormatter.format(summary.financial.expectedRevenue)}
- Receita recebida: ${brlFormatter.format(summary.financial.receivedRevenue)}
- Em aberto: ${brlFormatter.format(summary.financial.openAmount)} (${summary.financial.delinquencyRate}% de inadimplência)
- Despesas + Folha: ${brlFormatter.format(summary.financial.totalOutflows)}
- Saldo líquido: ${brlFormatter.format(summary.financial.netProfit)}
- Ticket médio por cão ativo: ${brlFormatter.format(summary.financial.averageTicket)}
- Composição da receita: ${summary.financial.compositionText}
- Dia mais cheio: ${summary.flow.busiestWeekday}
- Dia mais ocioso: ${summary.flow.quietestWeekday}
- Pico de entrada (check-in): ${summary.flow.peakCheckInHour}
- Pico de saída (check-out): ${summary.flow.peakCheckOutHour}
- Próximos feriados: ${
      summary.upcomingHolidays
        .map(
          (h) =>
            `${h.name} (${h.brDate}): ${h.hotelReserved}/${h.hotelCapacity} (${h.occupancyPercent}%)`
        )
        .join(" | ") || "Nenhum próximo cadastrado"
    }
- Aniversariantes no mês: ${summary.birthdays.totalInMonth}`;

    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: {
            parts: [
              {
                text: "Você é a nescAU em modo Copiloto Executivo da PetFlow. Seja objetiva, estratégica, precisa nos números fornecidos e não invente dados.",
              },
            ],
          },
          contents: [{ role: "user", parts: [{ text: promptPayload }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 550,
          },
        }),
        signal: AbortSignal.timeout(12_000),
      });

      if (response.ok) {
        const json = (await response.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text =
          json.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? "")
            .join("")
            .trim() ?? "";

        if (text) {
          return NextResponse.json(
            { analysis: text, engine: "gemini" },
            { status: 200 }
          );
        }
      }
    } catch {
      // Fall through to deterministic analysis
    }

    return NextResponse.json(
      {
        analysis: buildDeterministicExecutiveAnalysis(summary),
        engine: "fallback",
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Erro na análise executiva nescAU:", err);
    return NextResponse.json(
      { error: "Erro ao gerar análise executiva." },
      { status: 500 }
    );
  }
}
