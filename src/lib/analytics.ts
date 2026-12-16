import {
  getSaoPauloDayBounds,
  getSaoPauloTodayDateString,
  getWeekdayFromDateString,
} from "@/lib/date";
import {
  formatReferenceMonthLabel,
  getSaoPauloCurrentMonthString,
} from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

const SP_TIMEZONE = "America/Sao_Paulo";

export interface FinancialCompositionItem {
  key: "daycare" | "hotel" | "bath" | "store";
  label: string;
  amount: number;
  percentage: number;
}

export interface MonthlyFinancialEvolutionItem {
  referenceMonth: string;
  monthLabel: string;
  revenue: number;
  expenses: number;
  netProfit: number;
}

export interface FinancialAnalyticsSummary {
  referenceMonth: string;
  expectedRevenue: number;
  receivedRevenue: number;
  openAmount: number;
  delinquencyRate: number;
  expensesTotal: number;
  payrollTotal: number;
  totalOutflows: number;
  netProfit: number;
  activeDogsCount: number;
  averageTicket: number;
  composition: FinancialCompositionItem[];
  evolution6Months: MonthlyFinancialEvolutionItem[];
}

export interface WeekdayFlowItem {
  weekdayIndex: number;
  shortLabel: string;
  label: string;
  averageDogs: number;
  totalAccumulated: number;
  daysObserved: number;
  occupancyPercent: number;
}

export interface HourlyPeakBucket {
  key: string;
  label: string;
  checkIns: number;
  checkOuts: number;
}

export interface FlowByWeekdayAndHour {
  periodDays: number;
  daycareCapacity: number;
  weekdays: WeekdayFlowItem[];
  busiestWeekday: WeekdayFlowItem | null;
  quietestWeekday: WeekdayFlowItem | null;
  hourlyAll: HourlyPeakBucket[];
  hourlyByWeekday: Record<number, HourlyPeakBucket[]>;
  peakCheckInAll: HourlyPeakBucket | null;
  peakCheckOutAll: HourlyPeakBucket | null;
  peakByWeekday: Record<
    number,
    {
      peakCheckIn: HourlyPeakBucket | null;
      peakCheckOut: HourlyPeakBucket | null;
    }
  >;
}

export interface HolidayRadarItem {
  date: string;
  brDate: string;
  weekdayLabel: string;
  name: string;
  scope: "Nacional" | "SP";
  isPast: boolean;
  isToday: boolean;
  hotelCount: number;
  daycareCount: number;
  totalCount: number;
  hotelCapacity: number;
  occupancyPercent: number;
  availableHotelSpots: number;
  badge: "Lotação Alta" | "Disponível" | "Histórico";
}

export interface MonthlyBirthdayDog {
  dogId: string;
  dogName: string;
  breed: string;
  birthDate: string;
  dayOfMonth: number;
  month: number;
  turningAge: number;
  isToday: boolean;
  isUpcoming7Days: boolean;
  daysUntil: number;
  tutorId: string | null;
  tutorName: string | null;
  tutorPhone: string | null;
  alreadyGreetedThisYear: boolean;
}

export interface BranchIntelligencePayload {
  generatedAt: string;
  todaySP: string;
  currentMonthSP: string;
  branchName: string;
  daycareCapacity: number;
  hotelCapacity: number;
  financial: FinancialAnalyticsSummary | null;
  flow: FlowByWeekdayAndHour;
  holidays: HolidayRadarItem[];
  birthdays: MonthlyBirthdayDog[];
  birthdayMonth: number;
  birthdayYear: number;
}

export interface NescauExecutiveSummary {
  branchName: string;
  currentMonth: string;
  financial: {
    expectedRevenue: number;
    receivedRevenue: number;
    openAmount: number;
    delinquencyRate: number;
    totalOutflows: number;
    netProfit: number;
    averageTicket: number;
    compositionText: string;
  };
  flow: {
    busiestWeekday: string;
    quietestWeekday: string;
    peakCheckInHour: string;
    peakCheckOutHour: string;
  };
  upcomingHolidays: {
    name: string;
    brDate: string;
    hotelReserved: number;
    hotelCapacity: number;
    occupancyPercent: number;
  }[];
  birthdays: {
    totalInMonth: number;
    todayFirstNames: string[];
    upcomingFirstNames: string[];
  };
}

export const OFFICIAL_HOLIDAYS: {
  date: string;
  name: string;
  scope: "Nacional" | "SP";
}[] = [
  // 2026
  { date: "2026-01-01", name: "Confraternização Universal", scope: "Nacional" },
  { date: "2026-02-17", name: "Carnaval", scope: "Nacional" },
  { date: "2026-04-03", name: "Sexta-Feira Santa", scope: "Nacional" },
  { date: "2026-04-21", name: "Tiradentes", scope: "Nacional" },
  { date: "2026-05-01", name: "Dia do Trabalho", scope: "Nacional" },
  { date: "2026-06-04", name: "Corpus Christi", scope: "Nacional" },
  { date: "2026-07-09", name: "Revolução Constitucionalista", scope: "SP" },
  { date: "2026-09-07", name: "Independência do Brasil", scope: "Nacional" },
  { date: "2026-10-12", name: "Nossa Sra. Aparecida", scope: "Nacional" },
  { date: "2026-11-02", name: "Finados", scope: "Nacional" },
  { date: "2026-11-15", name: "Proclamação da República", scope: "Nacional" },
  { date: "2026-11-20", name: "Consciência Negra", scope: "Nacional" },
  { date: "2026-12-25", name: "Natal", scope: "Nacional" },
  { date: "2026-12-31", name: "Réveillon", scope: "Nacional" },
  // 2027
  { date: "2027-01-01", name: "Confraternização Universal", scope: "Nacional" },
  { date: "2027-02-09", name: "Carnaval", scope: "Nacional" },
  { date: "2027-03-26", name: "Sexta-Feira Santa", scope: "Nacional" },
  { date: "2027-04-21", name: "Tiradentes", scope: "Nacional" },
  { date: "2027-05-01", name: "Dia do Trabalho", scope: "Nacional" },
  { date: "2027-05-27", name: "Corpus Christi", scope: "Nacional" },
  { date: "2027-07-09", name: "Revolução Constitucionalista", scope: "SP" },
  { date: "2027-09-07", name: "Independência do Brasil", scope: "Nacional" },
  { date: "2027-10-12", name: "Nossa Sra. Aparecida", scope: "Nacional" },
  { date: "2027-11-02", name: "Finados", scope: "Nacional" },
  { date: "2027-11-15", name: "Proclamação da República", scope: "Nacional" },
  { date: "2027-11-20", name: "Consciência Negra", scope: "Nacional" },
  { date: "2027-12-25", name: "Natal", scope: "Nacional" },
  { date: "2027-12-31", name: "Réveillon", scope: "Nacional" },
];

const WEEKDAY_META: Record<number, { short: string; full: string }> = {
  1: { short: "Seg", full: "Segunda-feira" },
  2: { short: "Ter", full: "Terça-feira" },
  3: { short: "Qua", full: "Quarta-feira" },
  4: { short: "Qui", full: "Quinta-feira" },
  5: { short: "Sex", full: "Sexta-feira" },
  6: { short: "Sáb", full: "Sábado" },
  0: { short: "Dom", full: "Domingo" },
};

const WEEKDAY_DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const HOUR_BUCKETS: { key: string; label: string; minHour: number; maxHour: number }[] = [
  { key: "07", label: "07h–08h", minHour: 0, maxHour: 7 },
  { key: "08", label: "08h–09h", minHour: 8, maxHour: 8 },
  { key: "09", label: "09h–10h", minHour: 9, maxHour: 9 },
  { key: "10", label: "10h–11h", minHour: 10, maxHour: 10 },
  { key: "11", label: "11h–12h", minHour: 11, maxHour: 11 },
  { key: "12", label: "12h–13h", minHour: 12, maxHour: 12 },
  { key: "13", label: "13h–14h", minHour: 13, maxHour: 13 },
  { key: "14", label: "14h–15h", minHour: 14, maxHour: 14 },
  { key: "15", label: "15h–16h", minHour: 15, maxHour: 15 },
  { key: "16", label: "16h–17h", minHour: 16, maxHour: 16 },
  { key: "17", label: "17h–18h", minHour: 17, maxHour: 17 },
  { key: "18", label: "18h–19h", minHour: 18, maxHour: 18 },
  { key: "19+", label: "19h+", minHour: 19, maxHour: 23 },
];

function getMonthDateBoundsSP(referenceMonth: string) {
  const [yStr, mStr] = referenceMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: new Date(`${referenceMonth}-01T00:00:00.000-03:00`),
    end: new Date(
      `${referenceMonth}-${String(lastDay).padStart(2, "0")}T23:59:59.999-03:00`
    ),
  };
}

function getLastNMonthsSP(currentMonth: string, count = 6): string[] {
  const [yStr, mStr] = currentMonth.split("-");
  let y = Number(yStr);
  let m = Number(mStr);
  const months: string[] = [];
  for (let i = 0; i < count; i += 1) {
    months.unshift(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return months;
}

function getSaoPauloHour(date: Date): number {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: SP_TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).format(date);
  const parsed = Number(formatted);
  return Number.isNaN(parsed) ? 9 : parsed % 24;
}

function resolveHourBucketKey(hour: number): string {
  if (hour <= 7) return "07";
  if (hour >= 19) return "19+";
  return String(hour).padStart(2, "0");
}

function createEmptyHourlyBuckets(): HourlyPeakBucket[] {
  return HOUR_BUCKETS.map((b) => ({
    key: b.key,
    label: b.label,
    checkIns: 0,
    checkOuts: 0,
  }));
}

function pickPeak(
  buckets: HourlyPeakBucket[],
  field: "checkIns" | "checkOuts"
): HourlyPeakBucket | null {
  let best: HourlyPeakBucket | null = null;
  for (const b of buckets) {
    if (b[field] > 0 && (!best || b[field] > best[field])) {
      best = b;
    }
  }
  return best;
}

function getSaoPauloDateParts(date: Date): {
  year: number;
  month: number;
  day: number;
} {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: SP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  const [y, m, d] = formatted.split("-").map(Number);
  return { year: y, month: m, day: d };
}

export async function getFinancialAnalytics(
  tenantId: string,
  branchId: string,
  now = new Date()
): Promise<FinancialAnalyticsSummary> {
  const currentMonth = getSaoPauloCurrentMonthString(now);
  const last6Months = getLastNMonthsSP(currentMonth, 6);
  const oldestMonth = last6Months[0];
  const { start: oldestStart } = getMonthDateBoundsSP(oldestMonth);
  const { end: currentEnd } = getMonthDateBoundsSP(currentMonth);

  const [ledgers, expenses, payrolls, activeDogsCount] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where: {
        tenantId,
        branchId,
        referenceMonth: { in: last6Months },
        status: { in: ["OPEN", "PAID"] },
      },
      select: {
        category: true,
        amount: true,
        referenceMonth: true,
        status: true,
      },
    }),
    prisma.expenseEntry.findMany({
      where: {
        tenantId,
        branchId,
        status: "PAID",
        expenseDate: { gte: oldestStart, lte: currentEnd },
      },
      select: {
        amount: true,
        expenseDate: true,
      },
    }),
    prisma.staffPayrollRecord.findMany({
      where: {
        tenantId,
        branchId,
        referenceMonth: { in: last6Months },
        status: "PAID",
      },
      select: {
        netAmount: true,
        referenceMonth: true,
      },
    }),
    prisma.dog.count({
      where: {
        tenantId,
        branchId,
        isActive: true,
      },
    }),
  ]);

  let expectedRevenue = 0;
  let receivedRevenue = 0;
  let openAmount = 0;
  let daycareAmount = 0;
  let hotelAmount = 0;
  let bathAmount = 0;
  let storeAmount = 0;

  const monthlyMap = new Map<
    string,
    { revenue: number; expenses: number }
  >();
  for (const m of last6Months) {
    monthlyMap.set(m, { revenue: 0, expenses: 0 });
  }

  for (const entry of ledgers) {
    const val = Number(entry.amount ?? 0);
    const isCurrent = entry.referenceMonth === currentMonth;

    if (entry.status === "PAID") {
      const mBucket = monthlyMap.get(entry.referenceMonth);
      if (mBucket) {
        mBucket.revenue += val;
      }
    }

    if (isCurrent) {
      expectedRevenue += val;
      if (entry.status === "PAID") {
        receivedRevenue += val;
      } else if (entry.status === "OPEN") {
        openAmount += val;
      }

      if (entry.category === "HOTEL") {
        hotelAmount += val;
      } else if (entry.category === "BATH") {
        bathAmount += val;
      } else if (entry.category === "STORE") {
        storeAmount += val;
      } else if (entry.category === "DISCOUNT") {
        daycareAmount -= Math.abs(val);
      } else {
        daycareAmount += val;
      }
    }
  }

  let currentExpenses = 0;
  for (const exp of expenses) {
    const val = Number(exp.amount ?? 0);
    const expMonth = getSaoPauloCurrentMonthString(exp.expenseDate);
    const mBucket = monthlyMap.get(expMonth);
    if (mBucket) {
      mBucket.expenses += val;
    }
    if (expMonth === currentMonth) {
      currentExpenses += val;
    }
  }

  let currentPayroll = 0;
  for (const pay of payrolls) {
    const val = Number(pay.netAmount ?? 0);
    const mBucket = monthlyMap.get(pay.referenceMonth);
    if (mBucket) {
      mBucket.expenses += val;
    }
    if (pay.referenceMonth === currentMonth) {
      currentPayroll += val;
    }
  }

  const totalOutflows = currentExpenses + currentPayroll;
  const netProfit = receivedRevenue - totalOutflows;
  const delinquencyRate =
    expectedRevenue > 0
      ? Number(((openAmount / expectedRevenue) * 100).toFixed(1))
      : 0;
  const averageTicket =
    activeDogsCount > 0 ? expectedRevenue / activeDogsCount : 0;

  const compRaw = [
    { key: "daycare" as const, label: "Creche", amount: Math.max(0, daycareAmount) },
    { key: "hotel" as const, label: "Hotel", amount: Math.max(0, hotelAmount) },
    { key: "bath" as const, label: "Banhos", amount: Math.max(0, bathAmount) },
    { key: "store" as const, label: "Loja / PDV", amount: Math.max(0, storeAmount) },
  ];
  const compTotal = compRaw.reduce((acc, item) => acc + item.amount, 0);
  const composition: FinancialCompositionItem[] = compRaw.map((item) => ({
    key: item.key,
    label: item.label,
    amount: item.amount,
    percentage:
      compTotal > 0 ? Number(((item.amount / compTotal) * 100).toFixed(1)) : 0,
  }));

  const evolution6Months: MonthlyFinancialEvolutionItem[] = last6Months.map(
    (m) => {
      const data = monthlyMap.get(m) ?? { revenue: 0, expenses: 0 };
      const shortMonth = formatReferenceMonthLabel(m).split(" ")[0].slice(0, 3);
      return {
        referenceMonth: m,
        monthLabel: `${shortMonth}/${m.slice(2, 4)}`,
        revenue: Number(data.revenue.toFixed(2)),
        expenses: Number(data.expenses.toFixed(2)),
        netProfit: Number((data.revenue - data.expenses).toFixed(2)),
      };
    }
  );

  return {
    referenceMonth: currentMonth,
    expectedRevenue,
    receivedRevenue,
    openAmount,
    delinquencyRate,
    expensesTotal: currentExpenses,
    payrollTotal: currentPayroll,
    totalOutflows,
    netProfit,
    activeDogsCount,
    averageTicket,
    composition,
    evolution6Months,
  };
}

export async function getFlowAnalytics(
  tenantId: string,
  branchId: string,
  daycareCapacity: number,
  now = new Date(),
  periodDays = 90
): Promise<FlowByWeekdayAndHour> {
  const startDate = new Date(now.getTime() - periodDays * 24 * 60 * 60 * 1000);
  const startDateSP = getSaoPauloTodayDateString(startDate);
  const todaySP = getSaoPauloTodayDateString(now);

  const attendances = await prisma.attendance.findMany({
    where: {
      tenantId,
      branchId,
      date: { gte: startDateSP, lte: todaySP },
      status: { in: ["PRESENT", "CHECKED_OUT"] },
    },
    select: {
      date: true,
      checkInAt: true,
      checkOutAt: true,
    },
  });

  const weekdayTotals = new Map<number, { count: number; dates: Set<string> }>();
  const hourlyAll = createEmptyHourlyBuckets();
  const hourlyByWeekday: Record<number, HourlyPeakBucket[]> = {};

  for (const wd of WEEKDAY_DISPLAY_ORDER) {
    weekdayTotals.set(wd, { count: 0, dates: new Set() });
    hourlyByWeekday[wd] = createEmptyHourlyBuckets();
  }

  for (const att of attendances) {
    const wd = getWeekdayFromDateString(att.date);
    const wdEntry = weekdayTotals.get(wd);
    if (wdEntry) {
      wdEntry.count += 1;
      wdEntry.dates.add(att.date);
    }

    if (att.checkInAt) {
      const hour = getSaoPauloHour(att.checkInAt);
      const bucketKey = resolveHourBucketKey(hour);
      const allBucket = hourlyAll.find((b) => b.key === bucketKey);
      if (allBucket) allBucket.checkIns += 1;
      const wdBucket = hourlyByWeekday[wd]?.find((b) => b.key === bucketKey);
      if (wdBucket) wdBucket.checkIns += 1;
    }

    if (att.checkOutAt) {
      const hour = getSaoPauloHour(att.checkOutAt);
      const bucketKey = resolveHourBucketKey(hour);
      const allBucket = hourlyAll.find((b) => b.key === bucketKey);
      if (allBucket) allBucket.checkOuts += 1;
      const wdBucket = hourlyByWeekday[wd]?.find((b) => b.key === bucketKey);
      if (wdBucket) wdBucket.checkOuts += 1;
    }
  }

  const weekdays: WeekdayFlowItem[] = WEEKDAY_DISPLAY_ORDER.map((wd) => {
    const meta = WEEKDAY_META[wd];
    const data = weekdayTotals.get(wd) ?? { count: 0, dates: new Set() };
    const daysObserved = data.dates.size;
    const averageDogs =
      daysObserved > 0 ? Number((data.count / daysObserved).toFixed(1)) : 0;
    const occupancyPercent =
      daycareCapacity > 0
        ? Math.min(100, Math.round((averageDogs / daycareCapacity) * 100))
        : 0;
    return {
      weekdayIndex: wd,
      shortLabel: meta.short,
      label: meta.full,
      averageDogs,
      totalAccumulated: data.count,
      daysObserved,
      occupancyPercent,
    };
  });

  const activeWeekdays = weekdays.filter((w) => w.daysObserved > 0);
  const busiestWeekday =
    activeWeekdays.length > 0
      ? activeWeekdays.reduce((best, curr) =>
          curr.averageDogs > best.averageDogs ? curr : best
        )
      : null;

  // Para o dia mais ocioso, prioriza Seg–Sex se houver movimento, caso contrário considera todos os dias com dados
  const workWeekdaysWithData = activeWeekdays.filter(
    (w) => w.weekdayIndex >= 1 && w.weekdayIndex <= 5
  );
  const quietestPool =
    workWeekdaysWithData.length > 0 ? workWeekdaysWithData : activeWeekdays;
  const quietestWeekday =
    quietestPool.length > 0
      ? quietestPool.reduce((lowest, curr) =>
          curr.averageDogs < lowest.averageDogs ? curr : lowest
        )
      : null;

  const peakByWeekday: FlowByWeekdayAndHour["peakByWeekday"] = {};
  for (const wd of WEEKDAY_DISPLAY_ORDER) {
    peakByWeekday[wd] = {
      peakCheckIn: pickPeak(hourlyByWeekday[wd], "checkIns"),
      peakCheckOut: pickPeak(hourlyByWeekday[wd], "checkOuts"),
    };
  }

  return {
    periodDays,
    daycareCapacity,
    weekdays,
    busiestWeekday,
    quietestWeekday,
    hourlyAll,
    hourlyByWeekday,
    peakCheckInAll: pickPeak(hourlyAll, "checkIns"),
    peakCheckOutAll: pickPeak(hourlyAll, "checkOuts"),
    peakByWeekday,
  };
}

export async function getDateOccupancyRadar(
  tenantId: string,
  branchId: string,
  dateStr: string,
  hotelCapacity: number,
  name = "Data Consultada",
  scope: "Nacional" | "SP" = "Nacional",
  todaySP = getSaoPauloTodayDateString()
): Promise<HolidayRadarItem> {
  const isPast = dateStr < todaySP;
  const isToday = dateStr === todaySP;
  const { startOfDay, endOfDay } = getSaoPauloDayBounds(dateStr);
  const wd = getWeekdayFromDateString(dateStr);
  const weekdayLabel = WEEKDAY_META[wd]?.short ?? "";
  const [y, m, d] = dateStr.split("-");
  const brDate = `${d}/${m}/${y}`;

  let hotelCount = 0;
  let daycareCount = 0;

  if (isPast) {
    const attendances = await prisma.attendance.findMany({
      where: {
        tenantId,
        branchId,
        date: dateStr,
        status: { in: ["PRESENT", "CHECKED_OUT"] },
      },
      select: { modality: true },
    });
    for (const a of attendances) {
      if (a.modality === "HOTEL") {
        hotelCount += 1;
      } else {
        daycareCount += 1;
      }
    }
  } else {
    const [reservationsCount, expectedAttendances] = await Promise.all([
      prisma.hotelReservation.count({
        where: {
          tenantId,
          branchId,
          status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
          checkInDate: { lte: endOfDay },
          checkOutDate: { gte: startOfDay },
        },
      }),
      prisma.attendance.count({
        where: {
          tenantId,
          branchId,
          date: dateStr,
          modality: { not: "HOTEL" },
          status: { in: ["EXPECTED", "PRESENT", "CHECKED_OUT"] },
        },
      }),
    ]);
    hotelCount = reservationsCount;
    daycareCount = expectedAttendances;
  }

  const totalCount = hotelCount + daycareCount;
  const occupancyPercent =
    hotelCapacity > 0
      ? Math.min(100, Math.round((hotelCount / hotelCapacity) * 100))
      : 0;
  const availableHotelSpots = Math.max(0, hotelCapacity - hotelCount);
  const badge: HolidayRadarItem["badge"] = isPast
    ? "Histórico"
    : occupancyPercent >= 80
      ? "Lotação Alta"
      : "Disponível";

  return {
    date: dateStr,
    brDate,
    weekdayLabel,
    name,
    scope,
    isPast,
    isToday,
    hotelCount,
    daycareCount,
    totalCount,
    hotelCapacity,
    occupancyPercent,
    availableHotelSpots,
    badge,
  };
}

export async function getHolidaysRadar(
  tenantId: string,
  branchId: string,
  hotelCapacity: number,
  now = new Date()
): Promise<HolidayRadarItem[]> {
  const todaySP = getSaoPauloTodayDateString(now);

  // Batch queries for past attendances and future reservations to keep DB roundtrips minimal
  const pastDates = OFFICIAL_HOLIDAYS.filter((h) => h.date < todaySP).map(
    (h) => h.date
  );
  const futureHolidays = OFFICIAL_HOLIDAYS.filter((h) => h.date >= todaySP);

  const [pastAttendances, activeReservations, futureAttendances] =
    await Promise.all([
      pastDates.length > 0
        ? prisma.attendance.findMany({
            where: {
              tenantId,
              branchId,
              date: { in: pastDates },
              status: { in: ["PRESENT", "CHECKED_OUT"] },
            },
            select: { date: true, modality: true },
          })
        : Promise.resolve([]),
      futureHolidays.length > 0
        ? prisma.hotelReservation.findMany({
            where: {
              tenantId,
              branchId,
              status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
            },
            select: { checkInDate: true, checkOutDate: true },
          })
        : Promise.resolve([]),
      futureHolidays.length > 0
        ? prisma.attendance.findMany({
            where: {
              tenantId,
              branchId,
              date: { in: futureHolidays.map((h) => h.date) },
              modality: { not: "HOTEL" },
              status: { in: ["EXPECTED", "PRESENT", "CHECKED_OUT"] },
            },
            select: { date: true },
          })
        : Promise.resolve([]),
    ]);

  const pastMap = new Map<string, { hotel: number; daycare: number }>();
  for (const a of pastAttendances) {
    const curr = pastMap.get(a.date) ?? { hotel: 0, daycare: 0 };
    if (a.modality === "HOTEL") curr.hotel += 1;
    else curr.daycare += 1;
    pastMap.set(a.date, curr);
  }

  const futureDaycareMap = new Map<string, number>();
  for (const a of futureAttendances) {
    futureDaycareMap.set(a.date, (futureDaycareMap.get(a.date) ?? 0) + 1);
  }

  return OFFICIAL_HOLIDAYS.map((holiday) => {
    const isPast = holiday.date < todaySP;
    const isToday = holiday.date === todaySP;
    const wd = getWeekdayFromDateString(holiday.date);
    const weekdayLabel = WEEKDAY_META[wd]?.short ?? "";
    const [y, m, d] = holiday.date.split("-");
    const brDate = `${d}/${m}/${y}`;

    let hotelCount = 0;
    let daycareCount = 0;

    if (isPast) {
      const counts = pastMap.get(holiday.date) ?? { hotel: 0, daycare: 0 };
      hotelCount = counts.hotel;
      daycareCount = counts.daycare;
    } else {
      const { startOfDay, endOfDay } = getSaoPauloDayBounds(holiday.date);
      hotelCount = activeReservations.filter(
        (r) => r.checkInDate <= endOfDay && r.checkOutDate >= startOfDay
      ).length;
      daycareCount = futureDaycareMap.get(holiday.date) ?? 0;
    }

    const totalCount = hotelCount + daycareCount;
    const occupancyPercent =
      hotelCapacity > 0
        ? Math.min(100, Math.round((hotelCount / hotelCapacity) * 100))
        : 0;
    const availableHotelSpots = Math.max(0, hotelCapacity - hotelCount);
    const badge: HolidayRadarItem["badge"] = isPast
      ? "Histórico"
      : occupancyPercent >= 80
        ? "Lotação Alta"
        : "Disponível";

    return {
      date: holiday.date,
      brDate,
      weekdayLabel,
      name: holiday.name,
      scope: holiday.scope,
      isPast,
      isToday,
      hotelCount,
      daycareCount,
      totalCount,
      hotelCapacity,
      occupancyPercent,
      availableHotelSpots,
      badge,
    };
  });
}

export async function getMonthlyBirthdays(
  tenantId: string,
  branchId: string,
  targetMonth?: number,
  now = new Date()
): Promise<{
  month: number;
  year: number;
  dogs: MonthlyBirthdayDog[];
}> {
  const todayParts = getSaoPauloDateParts(now);
  const month =
    targetMonth && targetMonth >= 1 && targetMonth <= 12
      ? targetMonth
      : todayParts.month;
  const year = todayParts.year;

  const rawDogs = await prisma.dog.findMany({
    where: {
      tenantId,
      branchId,
      isActive: true,
      birthDate: { not: null },
    },
    select: {
      id: true,
      name: true,
      breed: true,
      birthDate: true,
      lastBirthdayGreetingYear: true,
      tutorLinks: {
        orderBy: { isPrimary: "desc" },
        take: 1,
        select: {
          tutor: {
            select: {
              id: true,
              name: true,
              phone: true,
            },
          },
        },
      },
    },
  });

  const todayUTC = Date.UTC(year, todayParts.month - 1, todayParts.day);
  const dogs: MonthlyBirthdayDog[] = [];

  for (const dog of rawDogs) {
    if (!dog.birthDate) continue;
    const bParts = getSaoPauloDateParts(dog.birthDate);
    if (bParts.month !== month) continue;

    const birthdayThisYearUTC = Date.UTC(year, month - 1, bParts.day);
    const daysUntil = Math.round(
      (birthdayThisYearUTC - todayUTC) / (24 * 60 * 60 * 1000)
    );
    const isToday = month === todayParts.month && bParts.day === todayParts.day;
    const isUpcoming7Days = daysUntil >= 0 && daysUntil <= 7;
    const turningAge = Math.max(0, year - bParts.year);
    const primaryTutor = dog.tutorLinks[0]?.tutor ?? null;

    dogs.push({
      dogId: dog.id,
      dogName: dog.name,
      breed: dog.breed,
      birthDate: `${String(bParts.year).padStart(4, "0")}-${String(
        bParts.month
      ).padStart(2, "0")}-${String(bParts.day).padStart(2, "0")}`,
      dayOfMonth: bParts.day,
      month: bParts.month,
      turningAge,
      isToday,
      isUpcoming7Days,
      daysUntil,
      tutorId: primaryTutor?.id ?? null,
      tutorName: primaryTutor?.name ?? null,
      tutorPhone: primaryTutor?.phone ?? null,
      alreadyGreetedThisYear: dog.lastBirthdayGreetingYear === year,
    });
  }

  dogs.sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.dogName.localeCompare(b.dogName));

  return { month, year, dogs };
}

export async function getBranchIntelligenceData(params: {
  tenantId: string;
  branchId: string;
  includeFinancial: boolean;
  birthdayMonth?: number;
  now?: Date;
}): Promise<BranchIntelligencePayload | null> {
  const { tenantId, branchId, includeFinancial, birthdayMonth } = params;
  const now = params.now ?? new Date();

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, tenantId },
    select: {
      id: true,
      name: true,
      maxDaycareCapacity: true,
      maxHotelCapacity: true,
    },
  });

  if (!branch) return null;

  const [financial, flow, holidays, birthdaysRes] = await Promise.all([
    includeFinancial
      ? getFinancialAnalytics(tenantId, branchId, now)
      : Promise.resolve(null),
    getFlowAnalytics(tenantId, branchId, branch.maxDaycareCapacity, now, 90),
    getHolidaysRadar(tenantId, branchId, branch.maxHotelCapacity, now),
    getMonthlyBirthdays(tenantId, branchId, birthdayMonth, now),
  ]);

  return {
    generatedAt: now.toISOString(),
    todaySP: getSaoPauloTodayDateString(now),
    currentMonthSP: getSaoPauloCurrentMonthString(now),
    branchName: branch.name,
    daycareCapacity: branch.maxDaycareCapacity,
    hotelCapacity: branch.maxHotelCapacity,
    financial,
    flow,
    holidays,
    birthdays: birthdaysRes.dogs,
    birthdayMonth: birthdaysRes.month,
    birthdayYear: birthdaysRes.year,
  };
}

export async function getNescauExecutiveSummary(
  tenantId: string,
  branchId: string,
  now = new Date()
): Promise<NescauExecutiveSummary | null> {
  const intel = await getBranchIntelligenceData({
    tenantId,
    branchId,
    includeFinancial: true,
    now,
  });

  if (!intel || !intel.financial) return null;

  const brl = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

  const compositionText = intel.financial.composition
    .map((c) => `${c.label}: ${brl.format(c.amount)} (${c.percentage}%)`)
    .join(" | ");

  const upcomingHolidays = intel.holidays
    .filter((h) => !h.isPast)
    .slice(0, 3)
    .map((h) => ({
      name: h.name,
      brDate: h.brDate,
      hotelReserved: h.hotelCount,
      hotelCapacity: h.hotelCapacity,
      occupancyPercent: h.occupancyPercent,
    }));

  const firstName = (full: string) => full.trim().split(/\s+/)[0] || full;

  return {
    branchName: intel.branchName,
    currentMonth: intel.currentMonthSP,
    financial: {
      expectedRevenue: intel.financial.expectedRevenue,
      receivedRevenue: intel.financial.receivedRevenue,
      openAmount: intel.financial.openAmount,
      delinquencyRate: intel.financial.delinquencyRate,
      totalOutflows: intel.financial.totalOutflows,
      netProfit: intel.financial.netProfit,
      averageTicket: intel.financial.averageTicket,
      compositionText,
    },
    flow: {
      busiestWeekday: intel.flow.busiestWeekday
        ? `${intel.flow.busiestWeekday.label} (média ${intel.flow.busiestWeekday.averageDogs} cães, ${intel.flow.busiestWeekday.occupancyPercent}% ocupação)`
        : "Sem dados suficientes",
      quietestWeekday: intel.flow.quietestWeekday
        ? `${intel.flow.quietestWeekday.label} (média ${intel.flow.quietestWeekday.averageDogs} cães, ${intel.flow.quietestWeekday.occupancyPercent}% ocupação)`
        : "Sem dados suficientes",
      peakCheckInHour: intel.flow.peakCheckInAll
        ? `${intel.flow.peakCheckInAll.label} (${intel.flow.peakCheckInAll.checkIns} check-ins)`
        : "Sem dados suficientes",
      peakCheckOutHour: intel.flow.peakCheckOutAll
        ? `${intel.flow.peakCheckOutAll.label} (${intel.flow.peakCheckOutAll.checkOuts} check-outs)`
        : "Sem dados suficientes",
    },
    upcomingHolidays,
    birthdays: {
      totalInMonth: intel.birthdays.length,
      todayFirstNames: intel.birthdays
        .filter((b) => b.isToday)
        .map((b) => firstName(b.dogName)),
      upcomingFirstNames: intel.birthdays
        .filter((b) => !b.isToday && b.isUpcoming7Days)
        .map((b) => `${firstName(b.dogName)} (dia ${String(b.dayOfMonth).padStart(2, "0")})`),
    },
  };
}
