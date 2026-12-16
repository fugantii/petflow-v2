const SP_TIMEZONE = "America/Sao_Paulo";

/**
 * Retorna a data atual no fuso America/Sao_Paulo no formato YYYY-MM-DD.
 */
export function getSaoPauloTodayDateString(baseDate = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(baseDate);
}

/**
 * Converte um Date (ou string ISO) para YYYY-MM-DD no fuso America/Sao_Paulo.
 */
export function toSaoPauloDateString(value: Date | string): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return getSaoPauloTodayDateString(d);
}

/**
 * Normaliza horários "8:00", "08:00", "08:00:00" ou "24:00" para "HH:mm".
 * Retorna null se o formato for inválido.
 */
export function normalizeTimeHHMM(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  let hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh === 24 && mm === 0) {
    hh = 0;
  }
  if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/**
 * Retorna o horário atual no fuso America/Sao_Paulo no formato HH:mm.
 */
export function getSaoPauloCurrentTimeString(baseDate = new Date()): string {
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    timeZone: SP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(baseDate);
  return normalizeTimeHHMM(formatted) ?? "09:00";
}

/**
 * Formata um Date (ou string ISO) para HH:mm em America/Sao_Paulo.
 */
export function formatTimeSP(value: Date | string | null | undefined): string {
  if (!value) return "--:--";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "--:--";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: SP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/**
 * Formata YYYY-MM-DD ou Date para DD/MM/YYYY em America/Sao_Paulo.
 */
export function formatDateBR(value: Date | string | null | undefined): string {
  if (!value) return "--/--/----";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-");
    return `${d}/${m}/${y}`;
  }
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "--/--/----";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: SP_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/**
 * Formata YYYY-MM-DD ou Date para DD/MM em America/Sao_Paulo.
 */
export function formatShortDateBR(value: Date | string | null | undefined): string {
  if (!value) return "--/--";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [, m, d] = value.split("-");
    return `${d}/${m}`;
  }
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "--/--";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: SP_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
  }).format(d);
}

/**
 * Retorna o dia da semana (0=Dom .. 6=Sab) de uma data YYYY-MM-DD em America/Sao_Paulo.
 */
export function getWeekdayFromDateString(dateStr: string): number {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? dateStr
    : getSaoPauloTodayDateString();
  const d = new Date(`${safe}T12:00:00-03:00`);
  return d.getUTCDay();
}

/**
 * Cria um Date combinando YYYY-MM-DD e HH:mm em America/Sao_Paulo (-03:00).
 */
export function buildSaoPauloDateTime(dateStr: string, timeStr: string): Date {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? dateStr
    : getSaoPauloTodayDateString();
  const cleanTime = normalizeTimeHHMM(timeStr) ?? "08:00";
  const parsed = new Date(`${safeDate}T${cleanTime}:00-03:00`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(`${getSaoPauloTodayDateString()}T08:00:00-03:00`);
  }
  return parsed;
}

/**
 * Enumera datas YYYY-MM-DD de startDateStr até endDateStr (inclusive).
 * Limitado a 90 dias por segurança.
 */
export function enumerateDateRange(
  startDateStr: string,
  endDateStr: string
): string[] {
  const start = new Date(`${startDateStr}T12:00:00-03:00`);
  const end = new Date(`${endDateStr}T12:00:00-03:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [startDateStr];
  }

  const dates: string[] = [];
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 90) {
    dates.push(getSaoPauloTodayDateString(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return dates;
}

/**
 * Retorna início e fim da semana (segunda a sábado/domingo) contendo dateStr.
 */
export function getWeekDateRange(dateStr: string): string[] {
  const base = new Date(`${dateStr}T12:00:00-03:00`);
  const day = base.getUTCDay(); // 0=Sun, 1=Mon...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(base);
  monday.setUTCDate(monday.getUTCDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  return enumerateDateRange(
    getSaoPauloTodayDateString(monday),
    getSaoPauloTodayDateString(sunday)
  );
}

/**
 * Retorna todas as datas YYYY-MM-DD do mês da data informada.
 */
export function getMonthDateRange(dateStr: string): string[] {
  const [yearStr, monthStr] = dateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month) return [dateStr];

  const first = `${yearStr}-${monthStr}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const last = `${yearStr}-${monthStr}-${String(lastDay).padStart(2, "0")}`;
  return enumerateDateRange(first, last);
}

/**
 * Retorna início (00:00:00-03:00) e fim (23:59:59.999-03:00) de YYYY-MM-DD.
 */
export function getSaoPauloDayBounds(dateStr: string): {
  startOfDay: Date;
  endOfDay: Date;
} {
  return {
    startOfDay: new Date(`${dateStr}T00:00:00.000-03:00`),
    endOfDay: new Date(`${dateStr}T23:59:59.999-03:00`),
  };
}

/**
 * Retorna a data do último dia do mês (YYYY-MM-DD) e o Date às 23:59:59.999-03:00 em America/Sao_Paulo.
 */
export function getSaoPauloMonthEnd(referenceMonth: string): {
  lastDateStr: string;
  expiresAt: Date;
} {
  const [yStr, mStr] = referenceMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lastDateStr = `${yStr}-${mStr}-${String(lastDay).padStart(2, "0")}`;
  return {
    lastDateStr,
    expiresAt: new Date(`${lastDateStr}T23:59:59.999-03:00`),
  };
}
