/** Menstrual cycle statistics and predictions. Dates are 'YYYY-MM-DD' strings. */

export interface PeriodEntry {
  startDate: string;
  endDate: string | null;
}

export interface CyclePrediction {
  hasData: boolean;
  avgCycleLength: number;
  avgPeriodLength: number;
  /** Cycle lengths (days between consecutive starts) used for the average, newest first. */
  cycleLengths: number[];
  /** true when fewer than 2 usable cycles exist and the 28-day default is used. */
  usingDefault: boolean;
  isIrregular: boolean;
  lastStart: string | null;
  currentCycleDay: number | null;
  nextPeriodStart: string | null;
  nextPeriodEnd: string | null;
  daysUntilNextPeriod: number | null;
  ovulationDate: string | null;
  fertileStart: string | null;
  fertileEnd: string | null;
  isLate: boolean;
  daysLate: number;
}

const DEFAULT_CYCLE = 28;
const DEFAULT_PERIOD = 5;
const MIN_CYCLE = 15;
const MAX_CYCLE = 60;
const LUTEAL_DAYS = 14;
const DAY_MS = 86_400_000;

const toTime = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));

export function addDays(d: string, days: number): string {
  return new Date(toTime(d) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toTime(to) - toTime(from)) / DAY_MS);
}

const average = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function predictCycle(entries: PeriodEntry[], today: string): CyclePrediction {
  const sorted = [...entries]
    .filter((e) => e.startDate && e.startDate <= today)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  const empty: CyclePrediction = {
    hasData: false,
    avgCycleLength: DEFAULT_CYCLE,
    avgPeriodLength: DEFAULT_PERIOD,
    cycleLengths: [],
    usingDefault: true,
    isIrregular: false,
    lastStart: null,
    currentCycleDay: null,
    nextPeriodStart: null,
    nextPeriodEnd: null,
    daysUntilNextPeriod: null,
    ovulationDate: null,
    fertileStart: null,
    fertileEnd: null,
    isLate: false,
    daysLate: 0,
  };
  if (sorted.length === 0) return empty;

  // Gaps outside 15-60 days are treated as missed logs, not real cycles.
  const cycleLengths: number[] = [];
  for (let i = 0; i < sorted.length - 1 && cycleLengths.length < 6; i++) {
    const len = daysBetween(sorted[i + 1].startDate, sorted[i].startDate);
    if (len >= MIN_CYCLE && len <= MAX_CYCLE) cycleLengths.push(len);
  }

  const periodLengths = sorted
    .slice(0, 6)
    .filter((e) => e.endDate)
    .map((e) => daysBetween(e.startDate, e.endDate as string) + 1)
    .filter((n) => n >= 1 && n <= 15);

  const usingDefault = cycleLengths.length < 2;
  const avgCycleLength = usingDefault
    ? cycleLengths[0] ?? DEFAULT_CYCLE
    : Math.round(average(cycleLengths));
  const avgPeriodLength = periodLengths.length
    ? Math.round(average(periodLengths))
    : DEFAULT_PERIOD;
  const isIrregular =
    cycleLengths.length >= 2 && Math.max(...cycleLengths) - Math.min(...cycleLengths) > 7;

  const lastStart = sorted[0].startDate;
  const sinceLast = daysBetween(lastStart, today);
  const nextPeriodStart = addDays(lastStart, avgCycleLength);
  const daysUntilNextPeriod = daysBetween(today, nextPeriodStart);
  const ovulationDate = addDays(nextPeriodStart, -LUTEAL_DAYS);

  return {
    hasData: true,
    avgCycleLength,
    avgPeriodLength,
    cycleLengths,
    usingDefault,
    isIrregular,
    lastStart,
    currentCycleDay: sinceLast + 1,
    nextPeriodStart,
    nextPeriodEnd: addDays(nextPeriodStart, avgPeriodLength - 1),
    daysUntilNextPeriod,
    ovulationDate,
    fertileStart: addDays(ovulationDate, -5),
    fertileEnd: addDays(ovulationDate, 1),
    isLate: daysUntilNextPeriod < 0,
    daysLate: Math.max(0, -daysUntilNextPeriod),
  };
}
