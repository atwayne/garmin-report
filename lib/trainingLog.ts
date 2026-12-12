import type { ActivitySummary } from "./activities";
import { toLocalDateString } from "./format";

/** Distance text is shown inside the circle at or above this distance */
export const CIRCLE_DISTANCE_LABEL_MIN_M = 5_000;

/**
 * Circle visual category for the weekly training log.
 * Race overrides training-effect colors; unknown covers missing/unrecognized labels.
 */
export type TrainingLogCircleKind =
  | "race"
  | "low-aerobic"
  | "high-aerobic"
  | "anaerobic"
  | "unknown";

/** Legend entries shown above the training-log calendar */
export type TrainingLogLegendItem = {
  /** CSS modifier matching `.training-log__circle--*` */
  kind: Exclude<TrainingLogCircleKind, "unknown">;
  /** Short label for the legend row */
  label: string;
};

/** Ordered color key for the log board (matches fill categories) */
export const TRAINING_LOG_LEGEND: readonly TrainingLogLegendItem[] = [
  { kind: "low-aerobic", label: "Low aerobic" },
  { kind: "high-aerobic", label: "High" },
  { kind: "anaerobic", label: "Anaerobic" },
  { kind: "race", label: "Race" },
] as const;

/** One calendar day inside a Mon–Sun training-log week */
export type TrainingLogDay = {
  /** YYYY-MM-DD */
  date: string;
  /** True when the day is after today (blank cell) */
  isFuture: boolean;
  /** Activities that started on this calendar day */
  activities: ActivitySummary[];
};

/** One Mon–Sun week row in the training log */
export type TrainingLogWeek = {
  /** Monday YYYY-MM-DD */
  weekStart: string;
  /** Sunday YYYY-MM-DD */
  weekEnd: string;
  /** Display label such as "Dec 7 – 13" or "Oct 26 – Nov 1" */
  rangeLabel: string;
  /** Sum of distances for activities in this week (meters) */
  totalDistanceM: number;
  /**
   * Weekly distance goal target in meters when one is set for this week;
   * null when no goal exists (no progress indicator in the UI).
   */
  goalTargetDistanceM: number | null;
  /** Seven day cells, Monday → Sunday */
  days: TrainingLogDay[];
};

/** Short month names for week range labels */
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * List-badge text for Garmin training-effect enums.
 * Keys match the values stored in activities.training_effect_label.
 */
export const TRAINING_EFFECT_LIST_LABEL: Record<string, string> = {
  AEROBIC_BASE: "aerobic_base",
  RECOVERY: "recovery",
  TEMPO: "tempo",
  LACTATE_THRESHOLD: "lactate_threshold",
  VO2MAX: "vo2max",
  UNKNOWN: "unknown",
  ANAEROBIC_CAPACITY: "anaerobic_capacity",
  SPEED: "speed",
};

/**
 * Workout-effect label for activity-list badges.
 * Returns null when the activity has no stored training-effect label.
 */
export function formatTrainingEffectListLabel(
  label: string | null | undefined,
): string | null {
  const raw = label?.trim();
  if (!raw) return null;
  return TRAINING_EFFECT_LIST_LABEL[raw] ?? raw.toLowerCase();
}

/**
 * Normalize Garmin TE labels (enum or display text) for category lookup.
 * Examples: "VO2 Max" → "VO2MAX", "Lactate Threshold" → "LACTATETHRESHOLD".
 */
function normalizeTrainingEffectKey(label: string | null | undefined): string {
  if (!label) return "";
  return label.trim().toUpperCase().replace(/[_-\s]+/g, "");
}

/** Low aerobic: Recovery / Base (and AEROBIC_BASE from the DB) */
const LOW_AEROBIC_KEYS = new Set([
  "RECOVERY",
  "BASE",
  "AEROBICBASE",
]);

/** High aerobic: Tempo / Threshold / VO2 Max */
const HIGH_AEROBIC_KEYS = new Set([
  "TEMPO",
  "THRESHOLD",
  "LACTATETHRESHOLD",
  "VO2MAX",
  "VO2",
]);

/**
 * Anaerobic: Anaerobic Capacity / Sprinting.
 * SPEED is the Garmin enum seen in this DB for sprint sessions.
 */
const ANAEROBIC_KEYS = new Set([
  "ANAEROBICCAPACITY",
  "ANAEROBIC",
  "SPRINTING",
  "SPRINT",
  "SPEED",
]);

/** Parse YYYY-MM-DD as local calendar parts */
function parseLocalDateParts(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/** Local Date at midnight for a YYYY-MM-DD string */
function parseLocalDate(value: string): Date | null {
  const parts = parseLocalDateParts(value);
  if (!parts) return null;
  return new Date(parts.year, parts.month - 1, parts.day);
}

/** Monday (local) of the week containing `date` */
export function startOfWeekMonday(date: Date): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = result.getDay(); // 0 Sun … 6 Sat
  const offset = day === 0 ? -6 : 1 - day;
  result.setDate(result.getDate() + offset);
  return result;
}

/** Sunday (local) of the week containing `date` */
export function endOfWeekSunday(date: Date): Date {
  const monday = startOfWeekMonday(date);
  return new Date(
    monday.getFullYear(),
    monday.getMonth(),
    monday.getDate() + 6,
  );
}

/** Format a Mon–Sun span like "Dec 7 – 13" or "Oct 26 – Nov 1" */
export function formatWeekRangeLabel(
  weekStart: string,
  weekEnd: string,
): string {
  const start = parseLocalDateParts(weekStart);
  const end = parseLocalDateParts(weekEnd);
  if (!start || !end) return `${weekStart} – ${weekEnd}`;

  const startLabel = `${SHORT_MONTHS[start.month - 1]} ${start.day}`;
  if (start.month === end.month && start.year === end.year) {
    return `${startLabel} – ${end.day}`;
  }
  return `${startLabel} – ${SHORT_MONTHS[end.month - 1]} ${end.day}`;
}

/**
 * Map a training-effect label to a fill category.
 * Accepts both human labels from the issue and Garmin enum strings from SQLite.
 */
export function getTrainingEffectCircleKind(
  trainingEffectLabel: string | null | undefined,
): Exclude<TrainingLogCircleKind, "race"> {
  const key = normalizeTrainingEffectKey(trainingEffectLabel);
  if (!key || key === "UNKNOWN") return "unknown";
  if (LOW_AEROBIC_KEYS.has(key)) return "low-aerobic";
  if (HIGH_AEROBIC_KEYS.has(key)) return "high-aerobic";
  if (ANAEROBIC_KEYS.has(key)) return "anaerobic";
  return "unknown";
}

/**
 * Pick the circle style for an activity.
 * Races always win so they stay visually distinct from TE colors.
 */
export function getTrainingLogCircleKind(
  activity: Pick<ActivitySummary, "eventType" | "trainingEffectLabel">,
): TrainingLogCircleKind {
  if (activity.eventType === "race") return "race";
  return getTrainingEffectCircleKind(activity.trainingEffectLabel);
}

/**
 * Map distance to a circle diameter in pixels.
 * Slightly larger than the original 18–72 range so week rows scan more easily (#22).
 */
export function getTrainingLogCircleSizePx(
  distanceM: number | null | undefined,
): number {
  const km = Math.max(0, (distanceM ?? 0) / 1000);
  const minPx = 22;
  const maxPx = 84;
  // Soft clamp so ~42 km fills the max without overshooting tiny runs
  const t = Math.min(1, km / 42);
  return Math.round(minPx + (maxPx - minPx) * Math.sqrt(t));
}

/** Compact distance label for inside the circle (hidden below 5 km) */
export function formatTrainingLogCircleDistance(
  distanceM: number | null | undefined,
): string | null {
  if (distanceM == null || !Number.isFinite(distanceM)) return null;
  if (distanceM < CIRCLE_DISTANCE_LABEL_MIN_M) return null;
  // Always one decimal so whole km still read as "30.0"
  return (distanceM / 1000).toFixed(1);
}

/**
 * Build Mon–Sun week rows from activities, newest week first.
 * Covers every week from the earliest activity Monday through this week's Sunday.
 * Optional `weeklyGoalTargets` maps Monday YYYY-MM-DD → goal meters.
 */
export function buildTrainingLogWeeks(
  activities: ActivitySummary[],
  now: Date = new Date(),
  weeklyGoalTargets: ReadonlyMap<string, number> = new Map(),
): TrainingLogWeek[] {
  const today = toLocalDateString(now);
  const currentWeekEnd = toLocalDateString(endOfWeekSunday(now));

  // Index activities by calendar day (multiple runs per day stay ordered)
  const byDate = new Map<string, ActivitySummary[]>();
  let earliestDate: string | null = null;

  for (const activity of activities) {
    const date = activity.calendarDate;
    if (!date) continue;
    const list = byDate.get(date);
    if (list) {
      list.push(activity);
    } else {
      byDate.set(date, [activity]);
    }
    if (!earliestDate || date < earliestDate) {
      earliestDate = date;
    }
  }

  if (!earliestDate) {
    // Still show the current empty week so the layout is visible
    earliestDate = today;
  }

  const earliest = parseLocalDate(earliestDate);
  if (!earliest) return [];

  let cursor = startOfWeekMonday(earliest);
  const weeks: TrainingLogWeek[] = [];

  // Walk forward Mon→Sun, then reverse so newest weeks appear first
  while (toLocalDateString(cursor) <= currentWeekEnd) {
    const weekStart = toLocalDateString(cursor);
    const weekEndDate = new Date(
      cursor.getFullYear(),
      cursor.getMonth(),
      cursor.getDate() + 6,
    );
    const weekEnd = toLocalDateString(weekEndDate);

    const days: TrainingLogDay[] = [];
    let totalDistanceM = 0;

    for (let offset = 0; offset < 7; offset += 1) {
      const dayDate = new Date(
        cursor.getFullYear(),
        cursor.getMonth(),
        cursor.getDate() + offset,
      );
      const date = toLocalDateString(dayDate);
      const dayActivities = byDate.get(date) ?? [];
      for (const activity of dayActivities) {
        totalDistanceM += activity.distanceM ?? 0;
      }
      days.push({
        date,
        isFuture: date > today,
        activities: dayActivities,
      });
    }

    // Only attach a goal when a positive target exists for this Monday
    const goalTarget = weeklyGoalTargets.get(weekStart);
    const goalTargetDistanceM =
      goalTarget != null && Number.isFinite(goalTarget) && goalTarget > 0
        ? goalTarget
        : null;

    weeks.push({
      weekStart,
      weekEnd,
      rangeLabel: formatWeekRangeLabel(weekStart, weekEnd),
      totalDistanceM,
      goalTargetDistanceM,
      days,
    });

    cursor = new Date(
      cursor.getFullYear(),
      cursor.getMonth(),
      cursor.getDate() + 7,
    );
  }

  weeks.reverse();
  return weeks;
}
