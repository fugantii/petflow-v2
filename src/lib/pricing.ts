import { WEEKDAY_OPTIONS } from "@/lib/constants";

export interface BranchPricingConfig {
  closingTime: string;
  lateFeePerBlock: number;
  lateFeeBlockMinutes: number;
  price1xWeek: number;
  price2xWeek: number;
  price3xWeek: number;
  price4xWeek: number;
  price5xWeek: number;
  extraDayPrice: number;
  defaultHotelDailyRate: number;
  siblingDiscountPercent: number;
}

export function extractBranchPricing(branch: {
  closingTime: string;
  lateFeePerBlock: unknown;
  lateFeeBlockMinutes: number;
  price1xWeek: unknown;
  price2xWeek: unknown;
  price3xWeek: unknown;
  price4xWeek: unknown;
  price5xWeek: unknown;
  extraDayPrice: unknown;
  defaultHotelDailyRate: unknown;
  siblingDiscountPercent: unknown;
}): BranchPricingConfig {
  return {
    closingTime: branch.closingTime,
    lateFeePerBlock: Number(branch.lateFeePerBlock),
    lateFeeBlockMinutes: branch.lateFeeBlockMinutes,
    price1xWeek: Number(branch.price1xWeek),
    price2xWeek: Number(branch.price2xWeek),
    price3xWeek: Number(branch.price3xWeek),
    price4xWeek: Number(branch.price4xWeek),
    price5xWeek: Number(branch.price5xWeek),
    extraDayPrice: Number(branch.extraDayPrice),
    defaultHotelDailyRate: Number(branch.defaultHotelDailyRate),
    siblingDiscountPercent: Number(branch.siblingDiscountPercent),
  };
}

export function getWeeklyPlanPrice(
  daysPerWeek: number,
  pricing: BranchPricingConfig
): number {
  if (daysPerWeek <= 0) return 0;
  if (daysPerWeek === 1) return pricing.price1xWeek;
  if (daysPerWeek === 2) return pricing.price2xWeek;
  if (daysPerWeek === 3) return pricing.price3xWeek;
  if (daysPerWeek === 4) return pricing.price4xWeek;
  return pricing.price5xWeek;
}

export interface DogMonthlyFeeBreakdown {
  dogId: string;
  dogName: string;
  breed: string;
  fixedWeekdays: number[];
  weekdaysLabel: string;
  daysPerWeek: number;
  baseAmount: number;
  discountPercent: number;
  discountAmount: number;
  finalAmount: number;
}

export interface TutorMonthlyFeeCalculation {
  exemptFromServiceFees: boolean;
  items: DogMonthlyFeeBreakdown[];
  totalBaseAmount: number;
  totalDiscountAmount: number;
  totalAmount: number;
}

export function formatWeekdaysShort(fixedWeekdays: number[]): string {
  if (!fixedWeekdays || fixedWeekdays.length === 0) {
    return "Avulso / Sem dias fixos";
  }
  const sorted = [...fixedWeekdays].sort((a, b) => a - b);
  return sorted
    .map(
      (day) => WEEKDAY_OPTIONS.find((w) => w.value === day)?.short ?? String(day)
    )
    .join(", ");
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateTutorMonthlyFee(params: {
  dogs: {
    id: string;
    name: string;
    breed: string;
    fixedWeekdays: number[];
    isActive?: boolean;
  }[];
  pricing: BranchPricingConfig;
  exemptFromServiceFees: boolean;
}): TutorMonthlyFeeCalculation {
  const activeDogs = params.dogs.filter((d) => d.isActive !== false);

  // Ordena por maior frequência semanal para garantir que o 1º cão seja o plano principal
  // e o desconto de irmãos se aplique a partir do 2º cão com plano fixo.
  const enriched = activeDogs.map((d) => {
    const uniqueDays = Array.from(new Set(d.fixedWeekdays)).sort(
      (a, b) => a - b
    );
    const daysPerWeek = uniqueDays.length;
    const baseAmount = getWeeklyPlanPrice(daysPerWeek, params.pricing);
    return {
      dogId: d.id,
      dogName: d.name,
      breed: d.breed,
      fixedWeekdays: uniqueDays,
      weekdaysLabel: formatWeekdaysShort(uniqueDays),
      daysPerWeek,
      baseAmount,
    };
  });

  enriched.sort((a, b) => b.baseAmount - a.baseAmount || a.dogName.localeCompare(b.dogName));

  let paidDogPosition = 0;
  const items: DogMonthlyFeeBreakdown[] = enriched.map((item) => {
    if (params.exemptFromServiceFees) {
      return {
        ...item,
        discountPercent: 100,
        discountAmount: item.baseAmount,
        finalAmount: 0,
      };
    }

    if (item.baseAmount <= 0) {
      return {
        ...item,
        discountPercent: 0,
        discountAmount: 0,
        finalAmount: 0,
      };
    }

    paidDogPosition += 1;
    const discountPercent =
      paidDogPosition >= 2 ? Math.max(0, Math.min(100, params.pricing.siblingDiscountPercent)) : 0;
    const discountAmount = roundCurrency((item.baseAmount * discountPercent) / 100);
    const finalAmount = roundCurrency(Math.max(0, item.baseAmount - discountAmount));

    return {
      ...item,
      discountPercent,
      discountAmount,
      finalAmount,
    };
  });

  const totalBaseAmount = roundCurrency(
    items.reduce((acc, i) => acc + i.baseAmount, 0)
  );
  const totalDiscountAmount = roundCurrency(
    items.reduce((acc, i) => acc + i.discountAmount, 0)
  );
  const totalAmount = params.exemptFromServiceFees
    ? 0
    : roundCurrency(items.reduce((acc, i) => acc + i.finalAmount, 0));

  return {
    exemptFromServiceFees: params.exemptFromServiceFees,
    items,
    totalBaseAmount,
    totalDiscountAmount,
    totalAmount,
  };
}

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function formatDecimalCsvBR(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function getSaoPauloCurrentMonthString(baseDate = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).format(baseDate);
}

export function formatReferenceMonthLabel(referenceMonth: string): string {
  const [y, m] = referenceMonth.split("-");
  if (!y || !m) return referenceMonth;
  return `${m}/${y}`;
}
