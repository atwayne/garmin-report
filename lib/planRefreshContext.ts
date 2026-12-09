import { formatRecentWorkouts } from "@/lib/formatRecentWorkouts";
import { formatSleepHours } from "@/lib/format";
import { listHealthMetrics } from "@/lib/health";
import { getPlanDay } from "@/lib/planDb";
import type {
  CoachAnalyseContextOptions,
  PlanDayWorkout,
  PlanRefreshContextOptions,
} from "@/lib/planTypes";

/** Local calendar date as YYYY-MM-DD */
export function localIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Shift a YYYY-MM-DD date by a whole number of calendar days */
export function shiftIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return localIsoDate(date);
}

/** Inclusive last-7-days window ending on today (local) */
export function lastSevenDaysRange(today = localIsoDate()): {
  from: string;
  to: string;
} {
  return { from: shiftIsoDate(today, -6), to: today };
}

/** Inclusive last-3-days window ending on today (local) */
export function lastThreeDaysRange(today = localIsoDate()): {
  from: string;
  to: string;
} {
  return { from: shiftIsoDate(today, -2), to: today };
}

/**
 * Load optional Garmin history for a near-term plan refresh.
 * Only fetches the metrics the athlete opted into.
 */
export function loadPlanRefreshContext(
  options: PlanRefreshContextOptions,
): {
  from: string;
  to: string;
  workoutsText: string | null;
  sleepText: string | null;
  hrvText: string | null;
} {
  const { from, to } = lastSevenDaysRange();
  const workoutsText = options.includeWorkouts
    ? formatRecentWorkouts(from, to)
    : null;
  const health =
    options.includeSleep || options.includeHrv
      ? listHealthMetrics(from, to)
      : null;
  const sleepText =
    options.includeSleep && health ? formatRecentSleep(health.sleep) : null;
  const hrvText =
    options.includeHrv && health ? formatRecentHrv(health.hrv) : null;

  return { from, to, workoutsText, sleepText, hrvText };
}

/**
 * Load optional context for a single-activity coach analysis.
 * Health + workouts use the previous three days ending on the anchor date;
 * plan text pulls today's entry from the saved training plan.
 */
export function loadCoachAnalyseContext(
  options: CoachAnalyseContextOptions,
  anchorDate: string,
  excludeActivityId?: number,
): {
  from: string;
  to: string;
  workoutsText: string | null;
  healthText: string | null;
  planText: string | null;
} {
  const { from, to } = lastThreeDaysRange(anchorDate);
  const workoutsText = options.includeWorkouts
    ? formatRecentWorkouts(from, to, {
        excludeActivityIds:
          excludeActivityId != null ? [excludeActivityId] : undefined,
      })
    : null;

  const health =
    options.includeHealth ? listHealthMetrics(from, to) : null;
  const healthText =
    options.includeHealth && health
      ? [
          formatRecentSleep(health.sleep, "Sleep (previous 3 days):"),
          "",
          formatRecentHrv(health.hrv, "HRV (previous 3 days):"),
        ].join("\n")
      : null;

  const planText = options.includePlan
    ? formatTodaysPlan(anchorDate)
    : null;

  return { from, to, workoutsText, healthText, planText };
}

/** Compact overnight sleep lines for the LLM */
function formatRecentSleep(
  rows: Array<{
    calendarDate: string;
    sleepScore: number | null;
    totalSleepS: number | null;
    deepSleepS: number | null;
    remSleepS: number | null;
  }>,
  heading = "Sleep (last 7 days):",
): string {
  if (rows.length === 0) {
    return heading.replace(/:$/, "") + ": none in range.";
  }

  const lines = rows.map((row) => {
    const score =
      row.sleepScore != null ? `score=${Math.round(row.sleepScore)}` : "score=—";
    return [
      `- ${row.calendarDate}:`,
      score,
      `total=${formatSleepHours(row.totalSleepS)}`,
      `deep=${formatSleepHours(row.deepSleepS)}`,
      `rem=${formatSleepHours(row.remSleepS)}`,
    ].join(" ");
  });

  return [heading, ...lines].join("\n");
}

/** Compact HRV status lines for the LLM */
function formatRecentHrv(
  rows: Array<{
    calendarDate: string;
    weeklyAvg: number | null;
    lastNightAvg: number | null;
    status: string | null;
  }>,
  heading = "HRV (last 7 days):",
): string {
  if (rows.length === 0) {
    return heading.replace(/:$/, "") + ": none in range.";
  }

  const lines = rows.map((row) => {
    const night =
      row.lastNightAvg != null
        ? `${Math.round(row.lastNightAvg)} ms`
        : "—";
    const weekly =
      row.weeklyAvg != null ? `${Math.round(row.weeklyAvg)} ms` : "—";
    const status = row.status?.trim() || "—";
    return `- ${row.calendarDate}: lastNight=${night}, weeklyAvg=${weekly}, status=${status}`;
  });

  return [heading, ...lines].join("\n");
}

/**
 * Format the plan-module prescription for one calendar day.
 * Looks up the durable plan_days table so past dates remain available
 * after the rolling 7-day window has advanced.
 */
function formatTodaysPlan(anchorDate: string): string {
  const day = getPlanDay(anchorDate);
  if (!day) {
    return `No plan prescription found for ${anchorDate}.`;
  }
  return formatPlanDay(
    day,
    `Today's plan (${day.date}, ${day.dayOfWeek}):`,
  );
}

/**
 * Compact one PlanDayWorkout for coach / refresh prompts.
 * Callers can override the heading (e.g. associated vs calendar-day plan).
 */
export function formatPlanDay(
  day: PlanDayWorkout,
  heading = `Plan (${day.date}, ${day.dayOfWeek}):`,
): string {
  return [
    heading,
    `- Type: ${day.type}`,
    `- Title: ${day.title}`,
    `- Description: ${day.description}`,
    day.distanceKm != null ? `- Distance: ${day.distanceKm} km` : null,
    day.notes ? `- Notes: ${day.notes}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Format a manually associated training-plan day for coach prompts */
export function formatAssociatedPlan(day: PlanDayWorkout): string {
  return formatPlanDay(
    day,
    `Associated training plan (${day.date}, ${day.dayOfWeek}):`,
  );
}
