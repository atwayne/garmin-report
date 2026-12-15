import { listRunningActivities } from "@/lib/activities";
import type {
  CoachReviewPeriod,
  CoachReviewPeriodKind,
  CoachReviewPeriodOffset,
  CoachReviewPreset,
} from "@/lib/coachReviewTypes";
import {
  formatCalories,
  formatDistanceKm,
  formatDuration,
  formatHr,
  formatPace,
  formatSleepHours,
  getQuickRange,
  guessShareRangeTitle,
  shiftQuickRange,
  toLocalDateString,
} from "@/lib/format";
import { formatRecentWorkouts } from "@/lib/formatRecentWorkouts";
import { listHealthMetrics } from "@/lib/health";
import { formatGoalLine } from "@/lib/llm/prompts/plan";
import { listPlanDays, readSavedTrainingPlan } from "@/lib/planDb";
import { formatPlanDay } from "@/lib/planRefreshContext";
import type { PlanPhase } from "@/lib/planTypes";

/** Map a UI quick-action preset into kind + offset */
export function parseCoachReviewPreset(
  value: string,
): { kind: CoachReviewPeriodKind; offset: CoachReviewPeriodOffset } | null {
  switch (value.trim()) {
    case "week-current":
      return { kind: "week", offset: "current" };
    case "week-previous":
      return { kind: "week", offset: "previous" };
    case "month-current":
      return { kind: "month", offset: "current" };
    case "month-previous":
      return { kind: "month", offset: "previous" };
    default:
      return null;
  }
}

/** Resolve the inclusive review window for a preset (clamped through today) */
export function resolveCoachReviewPeriod(
  preset: CoachReviewPreset,
  now: Date = new Date(),
): CoachReviewPeriod {
  const parsed = parseCoachReviewPreset(preset);
  if (!parsed) {
    throw new Error(`Unknown coach review preset: ${preset}`);
  }

  const { kind, offset } = parsed;
  const today = toLocalDateString(now);
  const current = getQuickRange(kind, now);
  const range =
    offset === "current"
      ? current
      : shiftQuickRange(kind, current.from, -1, now);

  // Open periods only review completed days through today
  const to = range.to > today ? today : range.to;

  return {
    kind,
    offset,
    from: range.from,
    to,
    periodEnd: range.to,
    label: guessShareRangeTitle(range.from, range.to, now),
  };
}

/** Assembled training context for a period-review LLM call */
export type CoachPeriodReviewContext = {
  period: CoachReviewPeriod;
  /** True when there are no recorded runs in the window */
  empty: boolean;
  workoutCount: number;
  totalsText: string;
  workoutsText: string;
  healthText: string | null;
  planText: string | null;
  goalText: string | null;
};

/**
 * Load workouts, totals, health trends, and plan adherence for one period.
 * Never invents sessions — missing slices become explicit "none" lines.
 */
export function loadCoachPeriodReviewContext(
  period: CoachReviewPeriod,
): CoachPeriodReviewContext {
  const { from, to } = period;
  const { activities, totals } = listRunningActivities(from, to);
  const workoutsText = formatRecentWorkouts(from, to);
  const totalsText = formatPeriodTotals(totals, from, to);

  const health = listHealthMetrics(from, to);
  const healthText = [
    formatPeriodSleep(health.sleep, from, to),
    "",
    formatPeriodHrv(health.hrv, from, to),
  ].join("\n");

  const planDays = listPlanDays(from, to);
  const saved = readSavedTrainingPlan();
  const planText = formatPeriodPlan(planDays, saved.plan?.phases ?? [], period);
  const goalText =
    saved.goal.eventName.trim() && saved.goal.eventDate.trim()
      ? `Current plan goal: ${formatGoalLine(saved.goal)}`
      : null;

  return {
    period,
    empty: activities.length === 0,
    workoutCount: activities.length,
    totalsText,
    workoutsText,
    healthText,
    planText,
    goalText,
  };
}

/** Compact totals block for the review prompt */
function formatPeriodTotals(
  totals: {
    count: number;
    totalDistanceM: number;
    totalDurationS: number;
    totalCalories: number;
    totalElevationGainM: number;
    avgPaceSPerKm: number | null;
    avgHr: number | null;
  },
  from: string,
  to: string,
): string {
  return [
    `Training totals ${from} → ${to}:`,
    `- Runs: ${totals.count}`,
    `- Distance: ${formatDistanceKm(totals.totalDistanceM)}`,
    `- Duration: ${formatDuration(totals.totalDurationS)}`,
    `- Avg pace: ${formatPace(totals.avgPaceSPerKm)}`,
    `- Avg HR: ${formatHr(totals.avgHr)}`,
    `- Calories: ${formatCalories(totals.totalCalories)}`,
    `- Elevation gain: ${Math.round(totals.totalElevationGainM)} m`,
  ].join("\n");
}

/** Compact overnight sleep lines for the period */
function formatPeriodSleep(
  rows: Array<{
    calendarDate: string;
    sleepScore: number | null;
    totalSleepS: number | null;
    deepSleepS: number | null;
    remSleepS: number | null;
  }>,
  from: string,
  to: string,
): string {
  const heading = `Sleep (${from} → ${to}):`;
  if (rows.length === 0) {
    return `${heading} none in range.`;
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

/** Compact HRV status lines for the period */
function formatPeriodHrv(
  rows: Array<{
    calendarDate: string;
    weeklyAvg: number | null;
    lastNightAvg: number | null;
    status: string | null;
  }>,
  from: string,
  to: string,
): string {
  const heading = `HRV (${from} → ${to}):`;
  if (rows.length === 0) {
    return `${heading} none in range.`;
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
 * Plan prescriptions overlapping the period, plus any active phase labels.
 * Honest empty wording when nothing was scheduled.
 */
function formatPeriodPlan(
  days: ReturnType<typeof listPlanDays>,
  phases: PlanPhase[],
  period: CoachReviewPeriod,
): string {
  const lines: string[] = [
    `Plan for ${period.label} (${period.from} → ${period.to}):`,
  ];

  const overlappingPhases = phases.filter((phase) => {
    const start = phase.startDate?.trim() ?? "";
    const end = phase.endDate?.trim() ?? "";
    if (!start || !end) return false;
    return start <= period.to && end >= period.from;
  });

  if (overlappingPhases.length > 0) {
    lines.push("Phases overlapping this period:");
    for (const phase of overlappingPhases) {
      const focus = phase.focus?.trim() ? ` — ${phase.focus.trim()}` : "";
      lines.push(
        `- ${phase.name?.trim() || "Phase"} (${phase.startDate} → ${phase.endDate})${focus}`,
      );
    }
  } else {
    lines.push("Phases overlapping this period: none saved.");
  }

  if (days.length === 0) {
    lines.push("Scheduled days: none in range.");
    return lines.join("\n");
  }

  lines.push(`Scheduled days (${days.length}):`);
  for (const day of days) {
    lines.push(formatPlanDay(day));
  }
  return lines.join("\n");
}
