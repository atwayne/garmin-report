import { getQuickRange, toLocalDateString } from "@/lib/format";

/** Inclusive YYYY-MM-DD range used by Today comparison blocks */
export type TodayDateRange = {
  from: string;
  to: string;
};

/**
 * Calendar ranges for the Today home module.
 * Week alignment uses Mon–Sun shifted by exactly 52 weeks (364 days),
 * so weekdays and week-of-year stay matched — not a rolling 7-day lookback.
 */
export type TodayRanges = {
  /** Local calendar date for "today" */
  today: string;
  /** Local calendar date for "tomorrow" (today + 1) */
  tomorrow: string;
  /** Current Mon–Sun week containing today */
  thisWeek: TodayDateRange;
  /** Aligned Mon–Sun week one year earlier (52 weeks back) */
  lastYearWeek: TodayDateRange;
  /** Same calendar month/day one year earlier (Feb 29 → Feb 28 when needed) */
  todayLastYear: string;
};

/** Days in 52 weeks; keeps Mon–Sun weekday alignment when shifting a week */
const DAYS_PER_52_WEEKS = 364;

/**
 * Shift a YYYY-MM-DD date by whole calendar days.
 * Kept local so this module stays client-safe (no planDb / sqlite imports).
 */
function shiftIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return toLocalDateString(date);
}

/**
 * Same calendar date one year earlier.
 * When last year lacks that day (Feb 29), use the last day of that month.
 */
export function sameCalendarDateLastYear(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const candidate = new Date(year - 1, month - 1, day);
  // JS overflows invalid days (e.g. 2023-02-29 → Mar 1); clamp to month end
  if (candidate.getMonth() !== month - 1) {
    return toLocalDateString(new Date(year - 1, month, 0));
  }
  return toLocalDateString(candidate);
}

/** Shift an inclusive range by a whole number of calendar days */
export function shiftDateRange(
  range: TodayDateRange,
  days: number,
): TodayDateRange {
  return {
    from: shiftIsoDate(range.from, days),
    to: shiftIsoDate(range.to, days),
  };
}

/**
 * Resolve all Today-module date windows from a local "now".
 * Callers pass Date so tests / screenshots can freeze the clock.
 */
export function getTodayRanges(now: Date = new Date()): TodayRanges {
  const today = toLocalDateString(now);
  const thisWeek = getQuickRange("week", now);
  const lastYearWeek = shiftDateRange(thisWeek, -DAYS_PER_52_WEEKS);
  return {
    today,
    tomorrow: shiftIsoDate(today, 1),
    thisWeek,
    lastYearWeek,
    todayLastYear: sameCalendarDateLastYear(today),
  };
}

/** Human range label when from === to shows a single date */
export function formatTodayRangeLabel(range: TodayDateRange): string {
  if (range.from === range.to) return range.from;
  return `${range.from} – ${range.to}`;
}
