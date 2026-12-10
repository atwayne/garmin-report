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

/** One day of resting heart rate from daily_heart_rate */
export type DailyRestingHr = {
  calendarDate: string;
  /** Garmin resting heart rate (bpm) */
  restingHr: number | null;
  /** Rolling 7-day average resting HR (bpm) */
  lastSevenDaysAvgRestingHr: number | null;
};

/** One day of VO₂ max from daily_vo2_max (running sport) */
export type DailyVo2Max = {
  calendarDate: string;
  /** Running VO₂ max value */
  vo2Max: number | null;
  /** Estimated fitness age when available */
  fitnessAge: number | null;
};

/** Bundled health series for a date range */
export type HealthMetrics = {
  hrv: DailyHrv[];
  sleep: DailySleep[];
  bodyBattery: DailyBodyBattery[];
  restingHr: DailyRestingHr[];
  vo2Max: DailyVo2Max[];
};

/**
 * Load HRV, sleep, body battery, resting HR, and VO₂ max for an inclusive
 * YYYY-MM-DD range. Tables are queried independently so a missing metric
 * does not drop others.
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

  // Resting HR lives in daily_heart_rate (daily_summaries.resting_hr is unused)
  const restingHr = db
    .prepare(
      `
      SELECT
        calendar_date AS calendarDate,
        resting_hr AS restingHr,
        last_seven_days_avg_resting_hr AS lastSevenDaysAvgRestingHr
      FROM daily_heart_rate
      WHERE calendar_date >= ? AND calendar_date <= ?
      ORDER BY calendar_date ASC
      `,
    )
    .all(fromDate, toDate) as DailyRestingHr[];

  // App is running-focused; sport is part of the composite PK
  const vo2Max = db
    .prepare(
      `
      SELECT
        calendar_date AS calendarDate,
        vo2_max AS vo2Max,
        fitness_age AS fitnessAge
      FROM daily_vo2_max
      WHERE calendar_date >= ? AND calendar_date <= ?
        AND UPPER(sport) = 'RUNNING'
      ORDER BY calendar_date ASC
      `,
    )
    .all(fromDate, toDate) as DailyVo2Max[];

  return { hrv, sleep, bodyBattery, restingHr, vo2Max };
}

/** Wellness snapshot for a single calendar day (workout detail labels) */
export type DailyWellnessSnapshot = {
  /** Overnight HRV average in ms; null when no daily_hrv row */
  hrvMs: number | null;
  /** Resting heart rate in bpm; null when no daily_heart_rate row */
  restingHr: number | null;
};

/**
 * Load HRV + resting HR for one YYYY-MM-DD (used on the workout detail page).
 * Missing rows return nulls so the UI can hide or show placeholders.
 */
export function getDailyWellnessSnapshot(
  calendarDate: string,
): DailyWellnessSnapshot {
  const db = getDb();

  const hrvRow = db
    .prepare(
      `
      SELECT last_night_avg AS hrvMs
      FROM daily_hrv
      WHERE calendar_date = ?
      `,
    )
    .get(calendarDate) as { hrvMs: number | null } | undefined;

  const restingRow = db
    .prepare(
      `
      SELECT resting_hr AS restingHr
      FROM daily_heart_rate
      WHERE calendar_date = ?
      `,
    )
    .get(calendarDate) as { restingHr: number | null } | undefined;

  return {
    hrvMs: hrvRow?.hrvMs ?? null,
    restingHr: restingRow?.restingHr ?? null,
  };
}
