import type { ActivitySummary } from "./activities";

/** How mileage bars are bucketed for a date range */
export type MileageGroupGrain = "day" | "week" | "month" | "year";

/** One bar / summary row after grouping activities by grain */
export type MileageGroup = {
  /** Stable sort/lookup key (e.g. 2026-03-01, 2026-W09, 2026-03, 2026) */
  key: string;
  /** Human-readable axis label */
  label: string;
  /** Inclusive calendar start of the bucket */
  from: string;
  /** Inclusive calendar end of the bucket (clipped to the selected range) */
  to: string;
  /** Number of runs in the bucket */
  count: number;
  /** Sum of distance in meters */
  totalDistanceM: number;
  /** Sum of moving duration in seconds */
  totalDurationS: number;
  /** Distance-weighted average pace (s/km); null when no distance */
  avgPaceSPerKm: number | null;
  /** Average HR across runs that have HR; null when none */
  avgHr: number | null;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Parse YYYY-MM-DD as a local-midnight Date */
function parseLocalDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Format a local Date as YYYY-MM-DD */
function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Coarse → fine cascade used when a grain collapses to a single bar */
const GRAIN_CASCADE: MileageGroupGrain[] = ["year", "month", "week", "day"];

/** Monday (local) of the week containing `date` */
function startOfWeekMonday(date: Date): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = result.getDay(); // 0 Sun … 6 Sat
  const offset = day === 0 ? -6 : 1 - day;
  result.setDate(result.getDate() + offset);
  return result;
}

/** First day of the calendar month */
function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** First day of the calendar year */
function startOfYear(date: Date): Date {
  return new Date(date.getFullYear(), 0, 1);
}

/** Advance a bucket start by one grain step */
function addGrain(date: Date, grain: MileageGroupGrain): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (grain === "day") {
    next.setDate(next.getDate() + 1);
  } else if (grain === "week") {
    next.setDate(next.getDate() + 7);
  } else if (grain === "month") {
    next.setMonth(next.getMonth() + 1);
  } else {
    next.setFullYear(next.getFullYear() + 1);
  }
  return next;
}

/** Last inclusive day of a bucket that starts on `start` */
function endOfBucket(start: Date, grain: MileageGroupGrain): Date {
  const nextStart = addGrain(start, grain);
  return new Date(nextStart.getTime() - MS_PER_DAY);
}

/** Clamp a date into [min, max] inclusive */
function clampDate(date: Date, min: Date, max: Date): Date {
  if (date.getTime() < min.getTime()) return new Date(min.getTime());
  if (date.getTime() > max.getTime()) return new Date(max.getTime());
  return date;
}

/** ISO-like week number for Monday-based weeks */
function isoWeekParts(date: Date): { year: number; week: number } {
  const tmp = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // Thursday in current week decides the year
  tmp.setDate(tmp.getDate() + 3 - ((tmp.getDay() + 6) % 7));
  const week1 = new Date(tmp.getFullYear(), 0, 4);
  const week =
    1 +
    Math.round(
      ((tmp.getTime() - week1.getTime()) / MS_PER_DAY -
        3 +
        ((week1.getDay() + 6) % 7)) /
        7,
    );
  return { year: tmp.getFullYear(), week };
}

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

/** Axis / table label for a bucket */
function formatGroupLabel(
  start: Date,
  end: Date,
  grain: MileageGroupGrain,
): string {
  if (grain === "day") {
    return `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()}`;
  }

  if (grain === "week") {
    const sameMonth = start.getMonth() === end.getMonth();
    if (sameMonth) {
      return `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()}–${end.getDate()}`;
    }
    return `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()} – ${SHORT_MONTHS[end.getMonth()]} ${end.getDate()}`;
  }

  // Month grain only appears within a single calendar year, so drop the year
  // and keep the 3-letter abbrev so dense year charts don't truncate labels.
  if (grain === "month") {
    return SHORT_MONTHS[start.getMonth()];
  }

  return String(start.getFullYear());
}

/** Stable key used to map activities into buckets */
function groupKeyForDate(date: Date, grain: MileageGroupGrain): string {
  if (grain === "day") {
    return formatLocalDate(date);
  }
  if (grain === "week") {
    const { year, week } = isoWeekParts(date);
    return `${year}-W${String(week).padStart(2, "0")}`;
  }
  if (grain === "month") {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }
  return String(date.getFullYear());
}

/** First calendar day of the grain bucket containing `date` */
function bucketStartForDate(date: Date, grain: MileageGroupGrain): Date {
  if (grain === "day") {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }
  if (grain === "week") return startOfWeekMonday(date);
  if (grain === "month") return startOfMonth(date);
  return startOfYear(date);
}

/** Build empty buckets covering the inclusive [from, to] range */
function buildEmptyGroups(
  from: string,
  to: string,
  grain: MileageGroupGrain,
): MileageGroup[] {
  const rangeStart = parseLocalDate(from);
  const rangeEnd = parseLocalDate(to);
  const groups: MileageGroup[] = [];

  let cursor = bucketStartForDate(rangeStart, grain);
  while (cursor.getTime() <= rangeEnd.getTime()) {
    const rawEnd = endOfBucket(cursor, grain);
    const clippedStart = clampDate(cursor, rangeStart, rangeEnd);
    const clippedEnd = clampDate(rawEnd, rangeStart, rangeEnd);

    groups.push({
      key: groupKeyForDate(cursor, grain),
      label: formatGroupLabel(clippedStart, clippedEnd, grain),
      from: formatLocalDate(clippedStart),
      to: formatLocalDate(clippedEnd),
      count: 0,
      totalDistanceM: 0,
      totalDurationS: 0,
      avgPaceSPerKm: null,
      avgHr: null,
    });

    cursor = addGrain(cursor, grain);
  }

  return groups;
}

/**
 * Choose bar grouping by starting coarse (year → month → week → day)
 * and stepping down whenever the range would produce only one group.
 */
export function resolveMileageGrain(from: string, to: string): MileageGroupGrain {
  for (const grain of GRAIN_CASCADE) {
    const bucketCount = buildEmptyGroups(from, to, grain).length;
    // Keep this grain when it yields multiple bars; day is the floor
    if (bucketCount > 1 || grain === "day") {
      return grain;
    }
  }

  return "day";
}

/** Aggregate activities into mileage groups for chart bars + summary */
export function groupMileageByRange(
  activities: ActivitySummary[],
  from: string,
  to: string,
): { grain: MileageGroupGrain; groups: MileageGroup[] } {
  const grain = resolveMileageGrain(from, to);
  const groups = buildEmptyGroups(from, to, grain);
  const byKey = new Map(groups.map((group) => [group.key, group]));

  // Track weighted pace / HR while folding activities into buckets
  const paceWeighted = new Map<string, { sum: number; distance: number }>();
  const hrAccum = new Map<string, { sum: number; count: number }>();

  for (const activity of activities) {
    if (!activity.calendarDate) continue;
    const activityDate = parseLocalDate(activity.calendarDate);
    const key = groupKeyForDate(activityDate, grain);
    const group = byKey.get(key);
    if (!group) continue;

    const distance = activity.distanceM ?? 0;
    const duration = activity.durationS ?? 0;
    group.count += 1;
    group.totalDistanceM += distance;
    group.totalDurationS += duration;

    let pace = activity.averagePaceSPerKm;
    if ((pace == null || pace <= 0) && distance > 0 && duration > 0) {
      pace = duration / (distance / 1000);
    }
    if (pace != null && pace > 0 && distance > 0) {
      const current = paceWeighted.get(key) ?? { sum: 0, distance: 0 };
      current.sum += pace * distance;
      current.distance += distance;
      paceWeighted.set(key, current);
    }

    if (activity.averageHr != null) {
      const current = hrAccum.get(key) ?? { sum: 0, count: 0 };
      current.sum += activity.averageHr;
      current.count += 1;
      hrAccum.set(key, current);
    }
  }

  for (const group of groups) {
    const pace = paceWeighted.get(group.key);
    group.avgPaceSPerKm =
      pace && pace.distance > 0 ? pace.sum / pace.distance : null;

    const hr = hrAccum.get(group.key);
    group.avgHr = hr && hr.count > 0 ? hr.sum / hr.count : null;
  }

  return { grain, groups };
}

/** Short label for the grain used in chart headings */
export function grainLabel(grain: MileageGroupGrain): string {
  if (grain === "day") return "day";
  if (grain === "week") return "week";
  if (grain === "month") return "month";
  return "year";
}
