import {
  getFlowAnalytics,
  getHolidaysRadar,
} from "@/lib/analytics";
import {
  formatDateBR,
  getSaoPauloTodayDateString,
} from "@/lib/date";
import {
  generateGeminiWithDiscovery,
  type GeminiSourceLink,
} from "@/lib/gemini";
import { getSaoPauloCurrentMonthString } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

const SP_TIMEZONE = "America/Sao_Paulo";

export interface ProactiveRunSummary {
  createdCount: number;
  byCategory: Record<string, number>;
}

export interface MarketRadarResult {
  status: "created" | "updated" | "skipped";
  reason?: "already_exists" | "cooldown" | "branch_not_found";
  retryAfterMinutes?: number;
  engine?: "gemini" | "fallback";
  insightId?: string;
}

function addDaysToDateString(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00-03:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return getSaoPauloTodayDateString(d);
}

function diffDaysBetweenDateStrings(laterStr: string, earlierStr: string): number {
  const d1 = new Date(`${laterStr}T12:00:00-03:00`).getTime();
  const d2 = new Date(`${earlierStr}T12:00:00-03:00`).getTime();
  return Math.round((d1 - d2) / (24 * 60 * 60 * 1000));
}

export function getIsoWeekKey(now = new Date()): string {
  const spStr = getSaoPauloTodayDateString(now);
  const date = new Date(`${spStr}T12:00:00Z`);
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function getSouthernHemisphereSeason(now = new Date()): string {
  const spStr = getSaoPauloTodayDateString(now);
  const [, mStr, dStr] = spStr.split("-");
  const m = Number(mStr);
  const d = Number(dStr);
  const md = m * 100 + d;
  if (md >= 1221 || md < 320) return "Verão";
  if (md >= 320 && md < 621) return "Outono";
  if (md >= 621 && md < 922) return "Inverno";
  return "Primavera";
}

function extractSafeRegionLabel(
  pixCity: string | null | undefined,
  address: string | null | undefined
): string {
  if (pixCity && pixCity.trim().length > 1) {
    return pixCity.trim();
  }
  if (address) {
    const ufMatch = address.match(/\b([A-Z]{2})\b/);
    if (ufMatch) {
      return `Região ${ufMatch[1]}, Brasil`;
    }
  }
  return "Brasil";
}

function getFirstName(fullName: string | null | undefined): string {
  if (!fullName) return "Tutor(a)";
  const first = fullName.trim().split(/\s+/)[0];
  return first || "Tutor(a)";
}

export async function runDailyBranchAnalysis(
  tenantId: string,
  branchId: string,
  now = new Date()
): Promise<ProactiveRunSummary> {
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, tenantId },
    select: {
      id: true,
      name: true,
      maxDaycareCapacity: true,
      maxHotelCapacity: true,
      defaultHotelDailyRate: true,
      tenant: { select: { name: true, isActive: true } },
    },
  });

  if (!branch || !branch.tenant.isActive) {
    return { createdCount: 0, byCategory: {} };
  }

  const todaySP = getSaoPauloTodayDateString(now);
  const currentMonthSP = getSaoPauloCurrentMonthString(now);
  const currentWeekSP = getIsoWeekKey(now);
  const start90DaysSP = addDaysToDateString(todaySP, -90);
  const start45DaysDate = new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000);
  const start14DaysSP = addDaysToDateString(todaySP, -14);
  const in30DaysDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [
    existingInsights,
    activeDogs,
    doneBaths90d,
    futureBaths,
    recentAttendances,
    expiringVaccines,
    recentHotelDogs,
    holidaysRadar,
    flowAnalytics,
  ] = await Promise.all([
    prisma.nescauInsight.findMany({
      where: { tenantId, branchId },
      select: { dedupeKey: true },
    }),
    prisma.dog.findMany({
      where: { tenantId, branchId, isActive: true },
      select: {
        id: true,
        name: true,
        fixedWeekdays: true,
        tutorLinks: {
          orderBy: { isPrimary: "desc" },
          take: 1,
          select: {
            tutor: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.bathAppointment.findMany({
      where: {
        tenantId,
        branchId,
        status: "DONE",
        scheduledDate: { gte: start90DaysSP, lte: todaySP },
      },
      select: { dogId: true, scheduledDate: true },
      orderBy: { scheduledDate: "asc" },
    }),
    prisma.bathAppointment.findMany({
      where: {
        tenantId,
        branchId,
        status: { in: ["REQUESTED", "SCHEDULED", "CALLED_TO_TV", "IN_PROGRESS"] },
        scheduledDate: { gte: todaySP },
      },
      select: { dogId: true },
    }),
    prisma.attendance.findMany({
      where: {
        tenantId,
        branchId,
        date: { gte: start14DaysSP, lte: todaySP },
        status: { in: ["PRESENT", "CHECKED_OUT"] },
        dog: { isActive: true },
      },
      select: {
        dogId: true,
        date: true,
        breakfastStatus: true,
        lunchStatus: true,
        dinnerStatus: true,
        stoolStatus: true,
        behaviors: true,
      },
      orderBy: { date: "desc" },
    }),
    prisma.vaccineRecord.findMany({
      where: {
        tenantId,
        dog: { branchId, isActive: true },
        expiresAt: { lte: in30DaysDate },
      },
      select: {
        dogId: true,
        name: true,
        expiresAt: true,
      },
      orderBy: { expiresAt: "asc" },
    }),
    prisma.hotelReservation.findMany({
      where: {
        tenantId,
        branchId,
        checkInDate: { gte: start45DaysDate },
        status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN", "COMPLETED"] },
      },
      select: { dogId: true },
    }),
    getHolidaysRadar(tenantId, branchId, branch.maxHotelCapacity, now),
    getFlowAnalytics(tenantId, branchId, branch.maxDaycareCapacity, now, 90),
  ]);

  const existingKeys = new Set(existingInsights.map((i) => i.dedupeKey));
  const dogMap = new Map(activeDogs.map((d) => [d.id, d]));

  type InsightInsert = {
    tenantId: string;
    branchId: string;
    dedupeKey: string;
    category: string;
    severity: string;
    title: string;
    summary: string;
    suggestedMessage: string | null;
    actionType: string;
    dogId: string | null;
    tutorId: string | null;
    expiresAt: Date | null;
  };

  const toCreate: InsightInsert[] = [];
  const pushIfNew = (item: InsightInsert) => {
    if (existingKeys.has(item.dedupeKey)) return;
    existingKeys.add(item.dedupeKey);
    toCreate.push(item);
  };

  // ---------------------------------------------------------------------------
  // 1. RECORRÊNCIA DE BANHOS (BATH_RECURRENCE)
  // ---------------------------------------------------------------------------
  const futureBathDogIds = new Set(futureBaths.map((b) => b.dogId));
  const bathsByDog = new Map<string, string[]>();
  for (const b of doneBaths90d) {
    const arr = bathsByDog.get(b.dogId) ?? [];
    arr.push(b.scheduledDate);
    bathsByDog.set(b.dogId, arr);
  }

  for (const [dogId, dates] of bathsByDog.entries()) {
    const dog = dogMap.get(dogId);
    if (!dog || futureBathDogIds.has(dogId)) continue;
    const uniqueDates = Array.from(new Set(dates)).sort();
    if (uniqueDates.length < 2) continue;

    const intervals: number[] = [];
    for (let i = 1; i < uniqueDates.length; i += 1) {
      const diff = diffDaysBetweenDateStrings(uniqueDates[i], uniqueDates[i - 1]);
      if (diff > 0) intervals.push(diff);
    }
    if (intervals.length === 0) continue;

    const avgIntervalDays = Math.round(
      intervals.reduce((a, b) => a + b, 0) / intervals.length
    );
    if (avgIntervalDays < 5 || avgIntervalDays > 35) continue;

    const lastBathDate = uniqueDates[uniqueDates.length - 1];
    const daysSinceLastBath = diffDaysBetweenDateStrings(todaySP, lastBathDate);
    const threshold = Math.max(avgIntervalDays * 1.4, avgIntervalDays + 4);

    if (daysSinceLastBath >= threshold) {
      const primaryTutor = dog.tutorLinks[0]?.tutor ?? null;
      const tutorFirst = getFirstName(primaryTutor?.name);
      pushIfNew({
        tenantId,
        branchId,
        dedupeKey: `BATH_RECURRENCE:${dog.id}:${currentMonthSP}`,
        category: "BATH_RECURRENCE",
        severity: "OPPORTUNITY",
        title: `Banho recorrente de ${dog.name} atrasado`,
        summary: `${dog.name} costuma tomar banho a cada ${avgIntervalDays} dias, mas o último foi há ${daysSinceLastBath} dias (${formatDateBR(lastBathDate)}) e não há agendamento futuro.`,
        suggestedMessage: `Olá, ${tutorFirst}! Tudo bem? Aqui é da ${branch.tenant.name} (${branch.name}). Notamos que já faz ${daysSinceLastBath} dias desde o último banho de ${dog.name}. Quer aproveitar para agendar o próximo banho e deixar ${dog.name} cheiroso(a) essa semana? 🐾🛁`,
        actionType: "SEND_TUTOR_MESSAGE",
        dogId: dog.id,
        tutorId: primaryTutor?.id ?? null,
        expiresAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 2. CAMPANHA DE FERIADOS (HOLIDAY_CAMPAIGN)
  // ---------------------------------------------------------------------------
  const targetHolidays = holidaysRadar.filter((h) => {
    if (h.isPast || h.occupancyPercent >= 85 || h.availableHotelSpots <= 0) {
      return false;
    }
    const daysUntil = diffDaysBetweenDateStrings(h.date, todaySP);
    return daysUntil >= 7 && daysUntil <= 21;
  });

  for (const h of targetHolidays) {
    const dedupeKey = `HOLIDAY_CAMPAIGN:${h.date}`;
    if (existingKeys.has(dedupeKey)) continue;

    const dailyRate = Number(branch.defaultHotelDailyRate ?? 140);
    const prompt = `Crie uma mini-campanha comercial objetiva para o feriado "${h.name}" (${h.brDate}) na unidade "${branch.name}".
Dados da unidade (sem dados pessoais):
- Vagas livres no hotel: ${h.availableHotelSpots} de ${h.hotelCapacity} (${h.occupancyPercent}% ocupado)
- Diária de 24h: R$ ${dailyRate.toFixed(2).replace(".", ",")}

Entregue em Português do Brasil, exatamente com estas 3 seções curtas:
1) Ideia de Pacote / Oferta:
2) Texto pronto para WhatsApp (use {{tutor}} como saudação genérica se precisar):
3) Legenda curta para Instagram:`;

    const geminiRes = await generateGeminiWithDiscovery({
      systemInstruction:
        "Você é a nescAU, assistente de marketing pet da PetFlow. Seja criativa, calorosa e objetiva. Nunca invente preços diferentes do informado.",
      prompt,
      temperature: 0.6,
      maxOutputTokens: 550,
    });

    const fallbackCampaign = `1) Ideia de Pacote / Oferta:
Pacote Feriado ${h.name} com diária de 24h (R$ ${dailyRate.toFixed(2).replace(".", ",")}) + check-in flexível e fotos diárias da rotina no pátio.

2) Texto pronto para WhatsApp:
Olá! O feriado de ${h.name} (${h.brDate}) está chegando e ainda temos ${h.availableHotelSpots} vaga(s) disponíveis no nosso Hotel na ${branch.name}! Garanta a hospedagem com carinho, rotina monitorada 24h e muita brincadeira. Quer reservar? 🐾

3) Legenda para Instagram:
Vai viajar no feriado de ${h.name}? Deixe seu melhor amigo em um hotel cheio de carinho, segurança e diversão na ${branch.name}! Vagas limitadas (${h.availableHotelSpots} restantes). 🐶✨`;

    const campaignText =
      geminiRes.ok && geminiRes.text ? geminiRes.text : fallbackCampaign;

    pushIfNew({
      tenantId,
      branchId,
      dedupeKey,
      category: "HOLIDAY_CAMPAIGN",
      severity: "OPPORTUNITY",
      title: `Campanha para ${h.name} (${h.brDate})`,
      summary: `Faltam ${diffDaysBetweenDateStrings(h.date, todaySP)} dias para ${h.name} e o Hotel está com ${h.occupancyPercent}% de ocupação (${h.availableHotelSpots} vaga(s) livres).`,
      suggestedMessage: campaignText,
      actionType: "COPY_CAMPAIGN",
      dogId: null,
      tutorId: null,
      expiresAt: new Date(`${h.date}T23:59:59-03:00`),
    });
  }

  // ---------------------------------------------------------------------------
  // 3. ANÁLISE DE COMPORTAMENTO E ALIMENTAÇÃO NO DIÁRIO (BEHAVIOR_ALERT)
  // ---------------------------------------------------------------------------
  const logsByDog = new Map<string, typeof recentAttendances>();
  for (const att of recentAttendances) {
    const arr = logsByDog.get(att.dogId) ?? [];
    if (arr.length < 5) {
      arr.push(att);
      logsByDog.set(att.dogId, arr);
    }
  }

  for (const [dogId, logs] of logsByDog.entries()) {
    const dog = dogMap.get(dogId);
    if (!dog || logs.length < 2) continue;

    let refusedMealDays = 0;
    let stoolAlertDays = 0;
    let stressBehaviorDays = 0;

    for (const log of logs) {
      const meals = [log.breakfastStatus, log.lunchStatus, log.dinnerStatus]
        .filter(Boolean)
        .map((s) => s!.toLowerCase());
      if (meals.some((m) => m.includes("recus"))) {
        refusedMealDays += 1;
      }

      const stool = log.stoolStatus?.trim().toLowerCase() ?? "";
      if (
        stool &&
        stool !== "normal" &&
        (stool.includes("diarre") ||
          stool.includes("mole") ||
          stool.includes("pastos") ||
          stool.includes("sangu") ||
          stool.includes("alter"))
      ) {
        stoolAlertDays += 1;
      }

      const behaviorsLower = (log.behaviors ?? []).map((b) => b.toLowerCase());
      if (
        behaviorsLower.some(
          (b) =>
            b.includes("apat") ||
            b.includes("estress") ||
            b.includes("stress") ||
            b.includes("ansios") ||
            b.includes("trist") ||
            b.includes("isolad") ||
            b.includes("prostrad")
        )
      ) {
        stressBehaviorDays += 1;
      }
    }

    const signals: string[] = [];
    if (refusedMealDays >= 2) {
      signals.push(`recusa alimentar em ${refusedMealDays} dia(s)`);
    }
    if (stoolAlertDays >= 2) {
      signals.push(`alteração de fezes em ${stoolAlertDays} dia(s)`);
    }
    if (stressBehaviorDays >= 2) {
      signals.push(`sinais de apatia/estresse em ${stressBehaviorDays} dia(s)`);
    }

    if (signals.length > 0) {
      const primaryTutor = dog.tutorLinks[0]?.tutor ?? null;
      pushIfNew({
        tenantId,
        branchId,
        dedupeKey: `BEHAVIOR_ALERT:${dog.id}:${currentWeekSP}`,
        category: "BEHAVIOR_ALERT",
        severity: "ATTENTION",
        title: `Atenção ao diário de ${dog.name}`,
        summary: `Nos últimos ${logs.length} registros do diário, ${dog.name} apresentou ${signals.join(" e ")}. Recomenda-se avaliação da Administração/Veterinária (este alerta automático não substitui avaliação médico-veterinária).`,
        suggestedMessage: null,
        actionType: "OPEN_DIARY",
        dogId: dog.id,
        tutorId: primaryTutor?.id ?? null,
        expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 4. ALERTAS PRÉVIOS DE VACINAÇÃO (VACCINE_ALERT)
  // ---------------------------------------------------------------------------
  const vaccinesByDog = new Map<
    string,
    { name: string; expiresAt: Date }[]
  >();
  for (const v of expiringVaccines) {
    const arr = vaccinesByDog.get(v.dogId) ?? [];
    arr.push({ name: v.name, expiresAt: v.expiresAt });
    vaccinesByDog.set(v.dogId, arr);
  }

  for (const [dogId, vacs] of vaccinesByDog.entries()) {
    const dog = dogMap.get(dogId);
    if (!dog || vacs.length === 0) continue;

    const earliest = vacs[0];
    const isExpired = earliest.expiresAt < now;
    const vacNames = vacs
      .slice(0, 2)
      .map((v) => v.name)
      .join(" e ");
    const formattedExp = formatDateBR(earliest.expiresAt);
    const primaryTutor = dog.tutorLinks[0]?.tutor ?? null;
    const tutorFirst = getFirstName(primaryTutor?.name);

    pushIfNew({
      tenantId,
      branchId,
      dedupeKey: `VACCINE_ALERT:${dog.id}:${currentMonthSP}`,
      category: "VACCINE_ALERT",
      severity: isExpired ? "ATTENTION" : "OPPORTUNITY",
      title: isExpired
        ? `Vacina vencida: ${dog.name}`
        : `Vacina vencendo em breve: ${dog.name}`,
      summary: isExpired
        ? `A vacina ${vacNames} de ${dog.name} venceu em ${formattedExp}. Envie o lembrete para manter a carteirinha em dia.`
        : `A vacina ${vacNames} de ${dog.name} vence em ${formattedExp} (nos próximos 30 dias).`,
      suggestedMessage: `Olá, ${tutorFirst}! Passando para lembrar com carinho que a vacina ${vacNames} de ${dog.name} ${isExpired ? `venceu em ${formattedExp}` : `vence em ${formattedExp}`}. Assim que atualizar com o(a) veterinário(a), lembre de enviar o comprovante pelo Portal para manter a proteção em dia! 🐾💉`,
      actionType: "SEND_TUTOR_MESSAGE",
      dogId: dog.id,
      tutorId: primaryTutor?.id ?? null,
      expiresAt: new Date(now.getTime() + 21 * 24 * 60 * 60 * 1000),
    });
  }

  // ---------------------------------------------------------------------------
  // 5. OCUPAÇÃO & OPORTUNIDADES COMERCIAIS (OCCUPANCY_OPPORTUNITY)
  // ---------------------------------------------------------------------------
  const quietest = flowAnalytics.quietestWeekday;
  const dogsWithRecentHotelOrBath = new Set<string>([
    ...doneBaths90d
      .filter((b) => diffDaysBetweenDateStrings(todaySP, b.scheduledDate) <= 45)
      .map((b) => b.dogId),
    ...recentHotelDogs.map((h) => h.dogId),
  ]);
  const daycareWithoutCrossSellCount = activeDogs.filter(
    (d) => d.fixedWeekdays.length > 0 && !dogsWithRecentHotelOrBath.has(d.id)
  ).length;

  if (
    (quietest && quietest.occupancyPercent < 65) ||
    daycareWithoutCrossSellCount >= 2
  ) {
    const dayLabel = quietest ? quietest.label : "dias de menor movimento";
    const occLabel = quietest ? `${quietest.occupancyPercent}%` : "baixa ocupação";
    pushIfNew({
      tenantId,
      branchId,
      dedupeKey: `OCCUPANCY_OPPORTUNITY:${currentWeekSP}`,
      category: "OCCUPANCY_OPPORTUNITY",
      severity: "OPPORTUNITY",
      title: `Oportunidade comercial (${dayLabel})`,
      summary: `${dayLabel} está com ${occLabel} de ocupação média na creche e há ${daycareWithoutCrossSellCount} cão(ães) de creche sem Banho ou Hotel nos últimos 45 dias.`,
      suggestedMessage: `🐾 Oportunidade na ${branch.name}: Que tal aproveitar ${dayLabel} para uma diária avulsa, reposição ou combo Creche + Banho? Temos horários especiais disponíveis nesta semana! Fale com a nossa equipe para reservar.`,
      actionType: "COPY_CAMPAIGN",
      dogId: null,
      tutorId: null,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    });
  }

  if (toCreate.length > 0) {
    await prisma.nescauInsight.createMany({
      data: toCreate,
      skipDuplicates: true,
    });
  }

  const byCategory: Record<string, number> = {};
  for (const item of toCreate) {
    byCategory[item.category] = (byCategory[item.category] ?? 0) + 1;
  }

  return {
    createdCount: toCreate.length,
    byCategory,
  };
}

export async function runWeeklyMarketRadar(
  tenantId: string,
  branchId: string,
  options: { force?: boolean; now?: Date } = {}
): Promise<MarketRadarResult> {
  const now = options.now ?? new Date();
  const force = Boolean(options.force);
  const weekKey = getIsoWeekKey(now);
  const dedupeKey = `MARKET_RADAR:${weekKey}`;

  const [branch, existing, dogSizes] = await Promise.all([
    prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      select: {
        id: true,
        name: true,
        address: true,
        pixCity: true,
        tenant: { select: { name: true, isActive: true } },
      },
    }),
    prisma.nescauInsight.findUnique({
      where: {
        tenantId_branchId_dedupeKey: { tenantId, branchId, dedupeKey },
      },
      select: { id: true, updatedAt: true },
    }),
    prisma.dog.groupBy({
      by: ["size"],
      where: { tenantId, branchId, isActive: true },
      _count: { _all: true },
    }),
  ]);

  if (!branch || !branch.tenant.isActive) {
    return { status: "skipped", reason: "branch_not_found" };
  }

  if (existing && !force) {
    return {
      status: "skipped",
      reason: "already_exists",
      insightId: existing.id,
    };
  }

  if (existing && force) {
    const elapsedMs = now.getTime() - existing.updatedAt.getTime();
    const cooldownMs = 60 * 60 * 1000;
    if (elapsedMs < cooldownMs) {
      const retryAfterMinutes = Math.max(
        1,
        Math.ceil((cooldownMs - elapsedMs) / 60_000)
      );
      return {
        status: "skipped",
        reason: "cooldown",
        retryAfterMinutes,
        insightId: existing.id,
      };
    }
  }

  const sizeCounts = { SMALL: 0, MEDIUM: 0, LARGE: 0 };
  for (const row of dogSizes) {
    sizeCounts[row.size] = row._count._all;
  }
  const totalActiveDogs =
    sizeCounts.SMALL + sizeCounts.MEDIUM + sizeCounts.LARGE;
  const region = extractSafeRegionLabel(branch.pixCity, branch.address);
  const season = getSouthernHemisphereSeason(now);

  const prompt = `Pesquise tendências reais e atuais do mercado pet brasileiro (creche canina, hotel para cães, banho e bem-estar animal) considerando o contexto abaixo (100% anonimizado):
- Região: ${region}
- Estação atual: ${season}
- Porte da unidade: ${totalActiveDogs} cães ativos (Pequeno: ${sizeCounts.SMALL}, Médio: ${sizeCounts.MEDIUM}, Grande: ${sizeCounts.LARGE})

Entregue EXATAMENTE 3 oportunidades práticas e atuais em tópicos (bullet points com "•") em Português do Brasil para a gestão desta creche/hotel aplicar nesta semana (ex.: cuidados sazonais de ${season}, tendências de serviços/enriquecimento ambiental ou estratégias comerciais no setor pet).`;

  const geminiRes = await generateGeminiWithDiscovery({
    systemInstruction:
      "Você é a nescAU, consultora de inteligência de mercado da PetFlow. Use a busca do Google para trazer tendências reais do setor pet no Brasil, sempre com tom prático e objetivo. Nunca invente links.",
    prompt,
    temperature: 0.5,
    maxOutputTokens: 700,
    useGoogleSearch: true,
    timeoutMs: 22_000,
  });

  const sources: GeminiSourceLink[] = geminiRes.sources ?? [];
  const fallbackSummary = `• Enriquecimento Sazonal (${season}): Adapte atividades de pátio e hidratação para a estação atual (${season}), oferecendo circuitos sensoriais para cães de porte médio/grande e áreas de descanso fresco.
• Combos de Conveniência (Creche + Estética): Tutores valorizam economia de tempo — destaque pacotes mensais que já incluem banho quinzenal ou hidratação de pelagem.
• Comunicação Transparente com Fotos e Rotina: Reforce o envio de atualizações do diário e momentos de socialização para aumentar a retenção e indicações orgânicas na região (${region}).`;

  const summary =
    geminiRes.ok && geminiRes.text ? geminiRes.text : fallbackSummary;
  const engine: "gemini" | "fallback" =
    geminiRes.ok && geminiRes.text ? "gemini" : "fallback";

  const upserted = await prisma.nescauInsight.upsert({
    where: {
      tenantId_branchId_dedupeKey: { tenantId, branchId, dedupeKey },
    },
    create: {
      tenantId,
      branchId,
      dedupeKey,
      category: "MARKET_TREND",
      severity: "INFO",
      title: `Radar de Mercado Pet (${weekKey})`,
      summary,
      suggestedMessage: null,
      actionType: sources.length > 0 ? "MARKET_LINKS" : "NONE",
      sourcesJson: sources.length > 0 ? JSON.parse(JSON.stringify(sources)) : undefined,
      status: "PENDING",
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    },
    update: {
      summary,
      actionType: sources.length > 0 ? "MARKET_LINKS" : "NONE",
      sourcesJson: sources.length > 0 ? JSON.parse(JSON.stringify(sources)) : undefined,
      status: "PENDING",
      actedAt: null,
      actedByUserId: null,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    },
    select: { id: true },
  });

  return {
    status: existing ? "updated" : "created",
    engine,
    insightId: upserted.id,
  };
}

export async function runProactiveForAllActiveBranches(now = new Date()) {
  const branches = await prisma.branch.findMany({
    where: {
      tenant: {
        isActive: true,
        nescauProactiveEnabled: true,
      },
    },
    select: {
      id: true,
      tenantId: true,
      name: true,
      tenant: {
        select: {
          nescauMarketRadarEnabled: true,
        },
      },
    },
  });

  const spWeekday = new Date(
    now.toLocaleString("en-US", { timeZone: SP_TIMEZONE })
  ).getDay();
  const isMonday = spWeekday === 1;

  let totalCreated = 0;
  let marketRadarsRun = 0;

  for (const branch of branches) {
    const daily = await runDailyBranchAnalysis(
      branch.tenantId,
      branch.id,
      now
    );
    totalCreated += daily.createdCount;

    if (isMonday && branch.tenant.nescauMarketRadarEnabled) {
      const radar = await runWeeklyMarketRadar(branch.tenantId, branch.id, {
        force: false,
        now,
      });
      if (radar.status === "created" || radar.status === "updated") {
        marketRadarsRun += 1;
      }
    }
  }

  return {
    branchesProcessed: branches.length,
    totalCreated,
    isMonday,
    marketRadarsRun,
  };
}
