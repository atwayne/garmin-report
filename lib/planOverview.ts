import type { PlanDayWorkout, PlanPhase } from "./planTypes";

/** Compact overview fields rendered at the top of the Plan module */
export type PlanOverview = {
  /** Earliest phase start (YYYY-MM-DD) */
  startDate: string;
  /** Latest phase end (YYYY-MM-DD) */
  endDate: string;
  /** Human progress label such as "Week 1, Day 3" */
  progressLabel: string;
  /** Race countdown label such as "94 days to race" */
  raceCountdownLabel: string | null;
  /** Today's unfinished workout, else the next upcoming workout */
  nextWorkout: PlanDayWorkout | null;
};

/** True when the prescription is a rest day (not a "workout") */
export function isPlanRestDay(day: PlanDayWorkout): boolean {
  return day.type.trim().toLowerCase() === "rest";
}

/**
 * Plan window from phase bounds.
 * Returns null when there are no usable phase dates.
 */
export function getPlanDateSpan(
  phases: PlanPhase[],
): { startDate: string; endDate: string } | null {
  let startDate: string | null = null;
  let endDate: string | null = null;

  for (const phase of phases) {
    const start = phase.startDate?.trim();
    const end = phase.endDate?.trim();
    if (start && /^\d{4}-\d{2}-\d{2}$/.test(start)) {
      if (!startDate || start < startDate) startDate = start;
    }
    if (end && /^\d{4}-\d{2}-\d{2}$/.test(end)) {
      if (!endDate || end > endDate) endDate = end;
    }
  }

  if (!startDate || !endDate) return null;
  return { startDate, endDate };
}

/** Whole-day difference: target − from (negative when target is earlier) */
function calendarDayOffset(fromIso: string, targetIso: string): number | null {
  const fromMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromIso);
  const targetMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetIso);
  if (!fromMatch || !targetMatch) return null;

  const fromMs = Date.UTC(
    Number(fromMatch[1]),
    Number(fromMatch[2]) - 1,
    Number(fromMatch[3]),
  );
  const targetMs = Date.UTC(
    Number(targetMatch[1]),
    Number(targetMatch[2]) - 1,
    Number(targetMatch[3]),
  );
  return Math.round((targetMs - fromMs) / 86_400_000);
}

/**
 * Progress relative to the plan start date.
 * Week 1 / Day 1 begins on the plan start day.
 */
export function formatPlanProgressLabel(
  startDate: string,
  endDate: string,
  today: string,
): string {
  const daysFromStart = calendarDayOffset(startDate, today);
  if (daysFromStart == null) return "—";

  if (daysFromStart < 0) {
    const daysUntil = -daysFromStart;
    return daysUntil === 1 ? "Starts tomorrow" : `Starts in ${daysUntil} days`;
  }

  if (today > endDate) {
    return "Plan complete";
  }

  const weekNumber = Math.floor(daysFromStart / 7) + 1;
  const dayNumber = (daysFromStart % 7) + 1;
  return `Week ${weekNumber}, Day ${dayNumber}`;
}

/** Countdown (or elapsed) label for the linked race date */
export function formatRaceCountdownLabel(
  eventDate: string,
  today: string,
): string | null {
  const trimmed = eventDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;

  const days = calendarDayOffset(today, trimmed);
  if (days == null) return null;

  if (days > 1) return `${days} days to race`;
  if (days === 1) return "1 day to race";
  if (days === 0) return "Race day";
  if (days === -1) return "1 day after race";
  return `${-days} days after race`;
}

/**
 * Pick the workout to highlight in the overview.
 * Prefer today's unfinished workout; otherwise the next upcoming workout.
 * Rest days are skipped. Completion comes from activity → plan links.
 */
export function selectNextPlanWorkout(
  days: PlanDayWorkout[],
  today: string,
  completedPlanDates: Iterable<string>,
): PlanDayWorkout | null {
  const completed = new Set(
    [...completedPlanDates].map((date) => date.trim()).filter(Boolean),
  );

  const workouts = days
    .filter((day) => day.date && !isPlanRestDay(day))
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  const todayWorkout = workouts.find((day) => day.date === today);
  if (todayWorkout && !completed.has(todayWorkout.date)) {
    return todayWorkout;
  }

  // After today (or when today is done / rest), take the next unfinished workout
  return (
    workouts.find((day) => day.date > today && !completed.has(day.date)) ?? null
  );
}

/** Build the compact Plan overview model from plan + race + completion state */
export function buildPlanOverview(options: {
  phases: PlanPhase[];
  upcomingDays: PlanDayWorkout[];
  eventDate: string;
  today: string;
  completedPlanDates: Iterable<string>;
}): PlanOverview | null {
  const span = getPlanDateSpan(options.phases);
  if (!span) return null;

  return {
    startDate: span.startDate,
    endDate: span.endDate,
    progressLabel: formatPlanProgressLabel(
      span.startDate,
      span.endDate,
      options.today,
    ),
    raceCountdownLabel: formatRaceCountdownLabel(
      options.eventDate,
      options.today,
    ),
    nextWorkout: selectNextPlanWorkout(
      options.upcomingDays,
      options.today,
      options.completedPlanDates,
    ),
  };
}
