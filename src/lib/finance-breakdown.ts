import type { LedgerCategory } from "@prisma/client";
import {
  calculateTutorMonthlyFee,
  type BranchPricingConfig,
  type TutorMonthlyFeeCalculation,
} from "@/lib/pricing";

export interface ChargeBreakdownItem {
  category: string;
  label: string;
  dogName?: string;
  quantity?: number;
  amount: number;
}

const CATEGORY_DEFAULT_LABELS: Record<LedgerCategory, string> = {
  MONTHLY: "Mensalidade de Creche",
  EXTRA_DAY: "Dia Extra / Diária Avulsa",
  HOTEL: "Diária de Hotel",
  BATH: "Banho & Tosa / Serviços",
  STORE: "Loja / PDV",
  LATE_FEE: "Taxa de Atraso",
  DISCOUNT: "Desconto",
};

export function parseItemsBreakdown(raw: unknown): ChargeBreakdownItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const parsed: ChargeBreakdownItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const obj = row as Record<string, unknown>;
    const label = typeof obj.label === "string" ? obj.label.trim() : "";
    const category =
      typeof obj.category === "string" ? obj.category.trim() : "MONTHLY";
    const amount = Number(obj.amount);
    if (!label || !Number.isFinite(amount)) continue;

    parsed.push({
      category,
      label,
      dogName:
        typeof obj.dogName === "string" && obj.dogName.trim()
          ? obj.dogName.trim()
          : undefined,
      quantity:
        typeof obj.quantity === "number" && Number.isFinite(obj.quantity)
          ? obj.quantity
          : undefined,
      amount,
    });
  }

  return parsed.length > 0 ? parsed : null;
}

export function buildMonthlyItemsBreakdown(
  calc: TutorMonthlyFeeCalculation
): ChargeBreakdownItem[] {
  const items: ChargeBreakdownItem[] = [];

  for (const dog of calc.items) {
    if (dog.daysPerWeek <= 0 && !calc.exemptFromServiceFees) {
      continue;
    }

    if (calc.exemptFromServiceFees) {
      items.push({
        category: "MONTHLY",
        label: `Mensalidade Creche (${dog.daysPerWeek}x/semana • ${dog.weekdaysLabel}) — Isento Sócio/Equipe`,
        dogName: dog.dogName,
        quantity: dog.daysPerWeek,
        amount: 0,
      });
      continue;
    }

    if (dog.discountPercent > 0 && dog.discountAmount > 0) {
      items.push({
        category: "MONTHLY",
        label: `Mensalidade Creche (${dog.daysPerWeek}x/semana • ${dog.weekdaysLabel})`,
        dogName: dog.dogName,
        quantity: dog.daysPerWeek,
        amount: dog.baseAmount,
      });
      items.push({
        category: "DISCOUNT",
        label: `Desconto 2º+ cão / irmãos (${dog.discountPercent}%)`,
        dogName: dog.dogName,
        amount: -dog.discountAmount,
      });
    } else {
      items.push({
        category: "MONTHLY",
        label: `Mensalidade Creche (${dog.daysPerWeek}x/semana • ${dog.weekdaysLabel})`,
        dogName: dog.dogName,
        quantity: dog.daysPerWeek,
        amount: dog.finalAmount,
      });
    }
  }

  return items;
}

export function buildHotelItemsBreakdown(params: {
  dogName: string;
  billedDays: number;
  dailyRate: number;
  extraHours: number;
  extraHoursFee: number;
  extraHoursWaived: boolean;
  exemptFromServiceFees?: boolean;
}): ChargeBreakdownItem[] {
  if (params.exemptFromServiceFees) {
    return [
      {
        category: "HOTEL",
        label: `Hospedagem Hotel (${params.billedDays} diária${params.billedDays === 1 ? "" : "s"} de 24h) — Isento Sócio/Equipe`,
        dogName: params.dogName,
        quantity: params.billedDays,
        amount: 0,
      },
    ];
  }

  const daysTotal = Math.round(params.billedDays * params.dailyRate * 100) / 100;
  const items: ChargeBreakdownItem[] = [
    {
      category: "HOTEL",
      label: `Diárias de hotel (${params.billedDays} × R$ ${params.dailyRate.toFixed(2).replace(".", ",")})`,
      dogName: params.dogName,
      quantity: params.billedDays,
      amount: daysTotal,
    },
  ];

  if (params.extraHours > 0 && params.extraHoursFee > 0 && !params.extraHoursWaived) {
    items.push({
      category: "HOTEL",
      label: `Horas adicionais de hotel (${params.extraHours}h)`,
      dogName: params.dogName,
      quantity: params.extraHours,
      amount: params.extraHoursFee,
    });
  }

  return items;
}

export function resolveLedgerItemsBreakdown(params: {
  rawItemsBreakdown: unknown;
  category: LedgerCategory;
  description: string;
  amount: number;
  dogName?: string | null;
  tutorDogs?: {
    id: string;
    name: string;
    breed: string;
    fixedWeekdays: number[];
    isActive?: boolean;
  }[];
  branchPricing?: BranchPricingConfig | null;
  exemptFromServiceFees?: boolean;
}): ChargeBreakdownItem[] {
  const stored = parseItemsBreakdown(params.rawItemsBreakdown);
  if (stored) return stored;

  if (
    params.category === "MONTHLY" &&
    params.tutorDogs &&
    params.tutorDogs.length > 0 &&
    params.branchPricing
  ) {
    const calc = calculateTutorMonthlyFee({
      dogs: params.tutorDogs,
      pricing: params.branchPricing,
      exemptFromServiceFees: Boolean(params.exemptFromServiceFees),
    });
    const rebuilt = buildMonthlyItemsBreakdown(calc);
    if (
      rebuilt.length > 0 &&
      Math.abs(calc.totalAmount - params.amount) < 0.05
    ) {
      return rebuilt;
    }
  }

  return [
    {
      category: params.category,
      label:
        params.description.trim() ||
        CATEGORY_DEFAULT_LABELS[params.category] ||
        "Lançamento",
      dogName: params.dogName ?? undefined,
      amount: params.amount,
    },
  ];
}
