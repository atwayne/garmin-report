import { getDb } from "./db";

/** One day of overnight HRV from daily_hrv */
export type DailyHrv = {
  calendarDate: string;
  /** Rolling weekly average (ms) */
  weeklyAvg: number | null;
  /** Last-night average HRV (ms) */
  lastNightAvg: number | null;
  lastNight5MinHigh: number | null;
  status: string | null;
  balancedLow: number | null;
  balancedUpper: number | null;
};

/** One night of sleep from daily_sleep */
export type DailySleep = {
  calendarDate: string;
  sleepScore: number | null;
  /** Total sleep time in seconds */
  totalSleepS: number | null;
  deepSleepS: number | null;
  lightSleepS: number | null;
  remSleepS: number | null;
  awakeS: number | null;
};

/** One day of body battery from daily_body_battery */
export type DailyBodyBattery = {
  calendarDate: string;
  /** Overnight charge recovered */
  charged: number | null;
  /** Daytime drain */
  drained: number | null;
  highest: number | null;
  lowest: number | null;
};

/** Bundled health series for a date range */
export type HealthMetrics = {
  hrv: DailyHrv[];
  sleep: DailySleep[];
  bodyBattery: DailyBodyBattery[];
};

/**
 * Load HRV, sleep, and body battery rows for an inclusive YYYY-MM-DD range.
 * Tables are queried independently so a missing metric does not drop others.
 */
export function listHealthMetrics(
  fromDate: string,
  toDate: string,
): HealthMetrics {
  const db = getDb();

  const hrv = db
    .prepare(
      `
      SELECT
        calendar_date AS calendarDate,
        weekly_avg AS weeklyAvg,
        last_night_avg AS lastNightAvg,
        last_night_5min_high AS lastNight5MinHigh,
        status,
        balanced_low AS balancedLow,
        balanced_upper AS balancedUpper
      FROM daily_hrv
      WHERE calendar_date >= ? AND calendar_date <= ?
      ORDER BY calendar_date ASC
      `,
    )
    .all(fromDate, toDate) as DailyHrv[];

  const sleep = db
    .prepare(
      `
      SELECT
        calendar_date AS calendarDate,
        sleep_score AS sleepScore,
        total_sleep_s AS totalSleepS,
        deep_sleep_s AS deepSleepS,
        light_sleep_s AS lightSleepS,
        rem_sleep_s AS remSleepS,
        awake_s AS awakeS
      FROM daily_sleep
      WHERE calendar_date >= ? AND calendar_date <= ?
      ORDER BY calendar_date ASC
      `,
    )
    .all(fromDate, toDate) as DailySleep[];

  const bodyBattery = db
    .prepare(
      `
      SELECT
        calendar_date AS calendarDate,
        charged,
        drained,
        highest,
        lowest
      FROM daily_body_battery
      WHERE calendar_date >= ? AND calendar_date <= ?
      ORDER BY calendar_date ASC
      `,
    )
    .all(fromDate, toDate) as DailyBodyBattery[];

  return { hrv, sleep, bodyBattery };
}
