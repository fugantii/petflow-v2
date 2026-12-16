import {
  buildMonthlyItemsBreakdown,
  type ChargeBreakdownItem,
} from "@/lib/finance-breakdown";
import { calculateTutorMonthlyFee, extractBranchPricing } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

export interface MonthlyPreviewEligibleTutor {
  tutorId: string;
  tutorName: string;
  dogsCount: number;
  dogNames: string[];
  exemptFromServiceFees: boolean;
  totalAmount: number;
  description: string;
  itemsBreakdown: ChargeBreakdownItem[];
}

export interface MonthlyPreviewAlreadyGeneratedTutor {
  tutorId: string;
  tutorName: string;
  amount: number;
  status: string;
}

export interface MonthlyBillingPreviewResult {
  referenceMonth: string;
  eligibleTutors: MonthlyPreviewEligibleTutor[];
  alreadyGeneratedTutors: MonthlyPreviewAlreadyGeneratedTutor[];
}

export async function computeMonthlyBillingPreview(params: {
  tenantId: string;
  branchId: string;
  referenceMonth: string;
}): Promise<MonthlyBillingPreviewResult | { error: string }> {
  const { tenantId, branchId, referenceMonth } = params;

  const [branch, tutors, existingMonthEntries] = await Promise.all([
    prisma.branch.findFirst({
      where: { id: branchId, tenantId },
    }),
    prisma.tutor.findMany({
      where: {
        tenantId,
        OR: [
          { branchId },
          {
            dogLinks: {
              some: {
                dog: { branchId, isActive: true },
              },
            },
          },
        ],
      },
      orderBy: { name: "asc" },
      include: {
        dogLinks: {
          where: {
            dog: {
              tenantId,
              branchId,
              isActive: true,
            },
          },
          include: {
            dog: {
              select: {
                id: true,
                name: true,
                breed: true,
                fixedWeekdays: true,
                isActive: true,
              },
            },
          },
        },
        contracts: {
          where: {
            tenantId,
            branchId,
            status: "SIGNED",
          },
          select: { id: true },
          take: 1,
        },
      },
    }),
    prisma.ledgerEntry.findMany({
      where: {
        tenantId,
        branchId,
        referenceMonth,
        category: "MONTHLY",
      },
      select: {
        tutorId: true,
        amount: true,
        status: true,
        tutor: { select: { name: true } },
      },
    }),
  ]);

  if (!branch) {
    return { error: "Filial ativa não encontrada." };
  }

  const existingByTutorId = new Map(
    existingMonthEntries.map((e) => [e.tutorId, e])
  );
  const pricing = extractBranchPricing(branch);

  const eligibleTutors: MonthlyPreviewEligibleTutor[] = [];
  const alreadyGeneratedTutors: MonthlyPreviewAlreadyGeneratedTutor[] = [];

  for (const tutor of tutors) {
    const activeDogs = tutor.dogLinks.map((l) => l.dog);
    const hasFixedWeekdays = activeDogs.some((d) => d.fixedWeekdays.length > 0);
    const hasSignedContract = tutor.contracts.length > 0;

    if (!hasFixedWeekdays && !hasSignedContract) {
      continue;
    }

    const existing = existingByTutorId.get(tutor.id);
    if (existing) {
      alreadyGeneratedTutors.push({
        tutorId: tutor.id,
        tutorName: existing.tutor.name,
        amount: Number(existing.amount),
        status: existing.status,
      });
      continue;
    }

    const calc = calculateTutorMonthlyFee({
      dogs: activeDogs,
      pricing,
      exemptFromServiceFees: tutor.exemptFromServiceFees,
    });

    if (!tutor.exemptFromServiceFees && calc.totalAmount <= 0) {
      continue;
    }

    const dogNames = activeDogs.map((d) => d.name);
    const description = tutor.exemptFromServiceFees
      ? `Mensalidade ${referenceMonth} (${dogNames.join(", ") || "Benefício Sócio/Equipe"}) — Isento`
      : `Mensalidade Creche ${referenceMonth} (${dogNames.join(", ") || tutor.name})`;

    eligibleTutors.push({
      tutorId: tutor.id,
      tutorName: tutor.name,
      dogsCount: activeDogs.length,
      dogNames,
      exemptFromServiceFees: tutor.exemptFromServiceFees,
      totalAmount: tutor.exemptFromServiceFees ? 0 : calc.totalAmount,
      description,
      itemsBreakdown: buildMonthlyItemsBreakdown(calc),
    });
  }

  return {
    referenceMonth,
    eligibleTutors,
    alreadyGeneratedTutors,
  };
}
