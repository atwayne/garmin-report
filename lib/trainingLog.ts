import type { ActivitySummary } from "./activities";
import { COURSE_LONG_MIN_M } from "./courseThumbnail";
import { toLocalDateString } from "./format";

/** Long-run threshold used for the special circle style (issue #9) */
export const LONG_RUN_MIN_M = COURSE_LONG_MIN_M;

/** Distance text is shown inside the circle at or above this distance */
export const CIRCLE_DISTANCE_LABEL_MIN_M = 5_000;

/** Circle visual category for the weekly training log */
export type TrainingLogCircleKind =
  | "race"
  | "long"
  | "trail"
  | "track"
  | "run";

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
 * Pick the circle style for an activity.
 * Races and long runs (>21 km) win over activity-type styles.
 */
export function getTrainingLogCircleKind(
  activity: ActivitySummary,
): TrainingLogCircleKind {
  if (activity.eventType === "race") return "race";
  if ((activity.distanceM ?? 0) >= LONG_RUN_MIN_M) return "long";
  if (activity.activityTypeKey === "trail_running") return "trail";
  if (activity.activityTypeKey === "track_running") return "track";
  return "run";
}

/**
 * Map distance to a circle diameter in pixels.
 * Short jogs stay compact; marathon-length runs approach the max size.
 */
export function getTrainingLogCircleSizePx(
  distanceM: number | null | undefined,
): number {
  const km = Math.max(0, (distanceM ?? 0) / 1000);
  const minPx = 28;
  const maxPx = 56;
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
  const km = distanceM / 1000;
  // Whole numbers stay clean ("21"); otherwise one decimal ("12.4")
  return Number.isInteger(km) || Math.abs(km - Math.round(km)) < 0.05
    ? String(Math.round(km))
    : km.toFixed(1);
}

/**
 * Build Mon–Sun week rows from activities, newest week first.
 * Covers every week from the earliest activity Monday through this week's Sunday.
 */
export function buildTrainingLogWeeks(
  activities: ActivitySummary[],
  now: Date = new Date(),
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

    weeks.push({
      weekStart,
      weekEnd,
      rangeLabel: formatWeekRangeLabel(weekStart, weekEnd),
      totalDistanceM,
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
