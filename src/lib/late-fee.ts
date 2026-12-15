import {
  formatTimeSP,
  getSaoPauloCurrentTimeString,
  getSaoPauloDayBounds,
  getSaoPauloTodayDateString,
  normalizeTimeHHMM,
} from "@/lib/date";
import { roundCurrency } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export interface LateFeeEvaluation {
  isAfterClosing: boolean;
  closingTime: string;
  checkoutTimeSP: string;
  lateMinutes: number;
  lateFeeBlockMinutes: number;
  lateFeePerBlock: number;
  blocksCount: number;
  calculatedAmount: number;
  finalAmount: number;
  waivedByGateArrival: boolean;
  arrivedAtGateTimeSP: string | null;
  exemptByBenefit: boolean;
  primaryTutorId: string | null;
  primaryTutorName: string | null;
  summaryMessage: string | null;
}

function timeHHMMToMinutes(hhmm: string): number {
  const normalized = normalizeTimeHHMM(hhmm) ?? "19:00";
  const [h, m] = normalized.split(":").map(Number);
  return h * 60 + m;
}

export async function evaluateCheckoutLateFee(params: {
  tenantId: string;
  branchId: string;
  dogId: string;
  now?: Date;
}): Promise<LateFeeEvaluation> {
  const now = params.now ?? new Date();
  const todaySP = getSaoPauloTodayDateString(now);
  const checkoutTimeSP = getSaoPauloCurrentTimeString(now);
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(todaySP);

  const [branch, dogLinks, gateNotice] = await Promise.all([
    prisma.branch.findFirst({
      where: { id: params.branchId, tenantId: params.tenantId },
      select: {
        closingTime: true,
        lateFeeBlockMinutes: true,
        lateFeePerBlock: true,
      },
    }),
    prisma.dogTutorLink.findMany({
      where: { tenantId: params.tenantId, dogId: params.dogId },
      include: {
        tutor: {
          select: { id: true, name: true, exemptFromServiceFees: true },
        },
      },
      orderBy: [{ isPrimary: "desc" }],
    }),
    prisma.pickupNotice.findFirst({
      where: {
        tenantId: params.tenantId,
        branchId: params.branchId,
        dogIds: { has: params.dogId },
        arrivedAtGate: true,
        arrivedAtGateAt: { not: null },
        createdAt: { gte: startOfDay, lte: endOfDay },
      },
      orderBy: { arrivedAtGateAt: "asc" },
      select: {
        arrivedAtGateAt: true,
      },
    }),
  ]);

  const closingTime = normalizeTimeHHMM(branch?.closingTime) ?? "19:00";
  const lateFeeBlockMinutes = Math.max(1, branch?.lateFeeBlockMinutes ?? 30);
  const lateFeePerBlock = Number(branch?.lateFeePerBlock ?? 0);

  const primaryTutor = dogLinks[0]?.tutor ?? null;
  const exemptByBenefit = dogLinks.some((l) => l.tutor.exemptFromServiceFees);

  const closingMinutes = timeHHMMToMinutes(closingTime);
  const checkoutMinutes = timeHHMMToMinutes(checkoutTimeSP);
  const lateMinutes = Math.max(0, checkoutMinutes - closingMinutes);
  const isAfterClosing = lateMinutes > 0;

  if (!isAfterClosing) {
    return {
      isAfterClosing: false,
      closingTime,
      checkoutTimeSP,
      lateMinutes: 0,
      lateFeeBlockMinutes,
      lateFeePerBlock,
      blocksCount: 0,
      calculatedAmount: 0,
      finalAmount: 0,
      waivedByGateArrival: false,
      arrivedAtGateTimeSP: null,
      exemptByBenefit,
      primaryTutorId: primaryTutor?.id ?? null,
      primaryTutorName: primaryTutor?.name ?? null,
      summaryMessage: null,
    };
  }

  let arrivedAtGateTimeSP: string | null = null;
  let arrivedBeforeClosing = false;
  if (gateNotice?.arrivedAtGateAt) {
    arrivedAtGateTimeSP = formatTimeSP(gateNotice.arrivedAtGateAt);
    const gateMinutes = timeHHMMToMinutes(arrivedAtGateTimeSP);
    arrivedBeforeClosing = gateMinutes <= closingMinutes;
  }

  const blocksCount = Math.ceil(lateMinutes / lateFeeBlockMinutes);
  const calculatedAmount =
    lateFeePerBlock > 0 ? roundCurrency(blocksCount * lateFeePerBlock) : 0;

  if (arrivedBeforeClosing) {
    return {
      isAfterClosing: true,
      closingTime,
      checkoutTimeSP,
      lateMinutes,
      lateFeeBlockMinutes,
      lateFeePerBlock,
      blocksCount,
      calculatedAmount,
      finalAmount: 0,
      waivedByGateArrival: true,
      arrivedAtGateTimeSP,
      exemptByBenefit,
      primaryTutorId: primaryTutor?.id ?? null,
      primaryTutorName: primaryTutor?.name ?? null,
      summaryMessage: `Saída após fechamento (${checkoutTimeSP} > ${closingTime}), porém taxa abonada pela chegada na portaria no horário (${arrivedAtGateTimeSP}).`,
    };
  }

  if (exemptByBenefit) {
    return {
      isAfterClosing: true,
      closingTime,
      checkoutTimeSP,
      lateMinutes,
      lateFeeBlockMinutes,
      lateFeePerBlock,
      blocksCount,
      calculatedAmount,
      finalAmount: 0,
      waivedByGateArrival: false,
      arrivedAtGateTimeSP,
      exemptByBenefit: true,
      primaryTutorId: primaryTutor?.id ?? null,
      primaryTutorName: primaryTutor?.name ?? null,
      summaryMessage:
        "Saída após fechamento, porém tutor possui Benefício Sócio/Equipe (isento de taxas).",
    };
  }

  return {
    isAfterClosing: true,
    closingTime,
    checkoutTimeSP,
    lateMinutes,
    lateFeeBlockMinutes,
    lateFeePerBlock,
    blocksCount,
    calculatedAmount,
    finalAmount: calculatedAmount,
    waivedByGateArrival: false,
    arrivedAtGateTimeSP,
    exemptByBenefit: false,
    primaryTutorId: primaryTutor?.id ?? null,
    primaryTutorName: primaryTutor?.name ?? null,
    summaryMessage:
      calculatedAmount > 0
        ? `Atraso de ${lateMinutes} min após ${closingTime} (${blocksCount} bloco(s) de ${lateFeeBlockMinutes} min).`
        : `Saída registrada ${lateMinutes} min após o fechamento (${closingTime}). Taxa por bloco configurada em R$ 0,00.`,
  };
}
