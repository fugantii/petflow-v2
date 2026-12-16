import {
  buildSaoPauloDateTime,
  normalizeTimeHHMM,
  toSaoPauloDateString,
} from "@/lib/date";
import { roundCurrency } from "@/lib/pricing";

export type HotelStayBillingParams = (
  | {
      checkInDate: string | Date;
      checkInTime?: string;
      checkOutDate: string | Date;
      checkOutTime?: string;
    }
  | {
      startDateTime: Date;
      endDateTime: Date;
    }
) & {
  dailyRate: number;
  extraHourRate: number;
  toleranceMinutes?: number;
};

export interface HotelStayBillingSuccess {
  ok: true;
  startDateTime: Date;
  endDateTime: Date;
  totalMinutes: number;
  formattedDuration: string;
  days: number;
  extraHours: number;
  dailyRate: number;
  extraHourRate: number;
  toleranceMinutes: number;
  daysTotal: number;
  extraHoursTotal: number;
  grandTotal: number;
  dailyCapApplied: boolean;
  summaryLabel: string;
}

export interface HotelStayBillingError {
  ok: false;
  error: string;
}

export type HotelStayBillingResult =
  | HotelStayBillingSuccess
  | HotelStayBillingError;

function resolveDateStringSP(value: string | Date): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  return toSaoPauloDateString(value);
}

export function formatHotelDuration(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  if (minutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h${String(minutes).padStart(2, "0")}`;
}

export function formatHotelStaySummaryLabel(
  days: number,
  extraHours: number,
  dailyCapApplied = false
): string {
  const safeDays = Math.max(1, Math.floor(days));
  const safeExtra = Math.max(0, Math.floor(extraHours));
  const dayPart = `${safeDays} diária${safeDays === 1 ? "" : "s"}`;

  if (dailyCapApplied) {
    return `${dayPart} (teto aplicado)`;
  }
  if (safeExtra > 0) {
    return `${dayPart} + ${safeExtra}h adiciona${safeExtra === 1 ? "l" : "is"}`;
  }
  return dayPart;
}

export function calculateHotelStayBilling(
  params: HotelStayBillingParams
): HotelStayBillingResult {
  let startDateTime: Date;
  let endDateTime: Date;

  if ("startDateTime" in params) {
    startDateTime = params.startDateTime;
    endDateTime = params.endDateTime;
  } else {
    const checkInDateStr = resolveDateStringSP(params.checkInDate);
    const checkOutDateStr = resolveDateStringSP(params.checkOutDate);
    const checkInTime = normalizeTimeHHMM(params.checkInTime ?? "09:00");
    const checkOutTime = normalizeTimeHHMM(params.checkOutTime ?? "09:00");

    if (!checkInTime || !checkOutTime) {
      return {
        ok: false,
        error: "Horário previsto inválido. Utilize o formato HH:mm.",
      };
    }

    startDateTime = buildSaoPauloDateTime(checkInDateStr, checkInTime);
    endDateTime = buildSaoPauloDateTime(checkOutDateStr, checkOutTime);
  }

  if (
    Number.isNaN(startDateTime.getTime()) ||
    Number.isNaN(endDateTime.getTime())
  ) {
    return {
      ok: false,
      error: "Data ou horário de hospedagem inválido.",
    };
  }

  if (endDateTime.getTime() <= startDateTime.getTime()) {
    return {
      ok: false,
      error:
        "A data e o horário de saída devem ser posteriores à entrada.",
    };
  }

  const totalMinutes = Math.round(
    (endDateTime.getTime() - startDateTime.getTime()) / 60000
  );
  const dailyRate = roundCurrency(Math.max(0, Number(params.dailyRate) || 0));
  const extraHourRate = roundCurrency(
    Math.max(0, Number(params.extraHourRate) || 0)
  );
  const toleranceMinutes = Math.max(
    0,
    Math.min(60, Math.round(params.toleranceMinutes ?? 15))
  );

  const MINUTES_PER_DAY = 1440;
  let days = 1;
  let extraHours = 0;
  let extraHoursTotal = 0;
  let dailyCapApplied = false;

  if (totalMinutes > MINUTES_PER_DAY) {
    const baseDays = Math.floor(totalMinutes / MINUTES_PER_DAY);
    const remainingMinutes = totalMinutes % MINUTES_PER_DAY;
    const rawExtraHours =
      remainingMinutes <= toleranceMinutes
        ? 0
        : Math.ceil(remainingMinutes / 60);
    const rawExtraCost = roundCurrency(rawExtraHours * extraHourRate);

    if (dailyRate > 0 && extraHourRate > 0 && rawExtraCost >= dailyRate) {
      days = baseDays + 1;
      extraHours = 0;
      extraHoursTotal = 0;
      dailyCapApplied = true;
    } else {
      days = baseDays;
      extraHours = rawExtraHours;
      extraHoursTotal = rawExtraCost;
      dailyCapApplied = false;
    }
  }

  const daysTotal = roundCurrency(days * dailyRate);
  const grandTotal = roundCurrency(daysTotal + extraHoursTotal);

  return {
    ok: true,
    startDateTime,
    endDateTime,
    totalMinutes,
    formattedDuration: formatHotelDuration(totalMinutes),
    days,
    extraHours,
    dailyRate,
    extraHourRate,
    toleranceMinutes,
    daysTotal,
    extraHoursTotal,
    grandTotal,
    dailyCapApplied,
    summaryLabel: formatHotelStaySummaryLabel(
      days,
      extraHours,
      dailyCapApplied
    ),
  };
}
