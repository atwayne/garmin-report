import type { ActivitySummary } from "@/lib/activities";

/**
 * iPhone 12–14 logical width. The share card uses this as its portrait canvas
 * so the saved image matches a phone screenshot.
 */
export const SHARE_CARD_WIDTH_PX = 390;

/**
 * iPhone 12–14 logical height. Short ranges keep at least this canvas so the
 * card still reads as a phone-ratio poster.
 */
export const SHARE_CARD_MIN_HEIGHT_PX = 844;

/** Group the mosaic by month once the selected runs cover this many months */
export const SHARE_THUMB_MONTH_GROUP_MIN_MONTHS = 2;

/** Short month names for mosaic section headers */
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

/** One calendar-month bucket of course thumbnails on the share card */
export type ShareThumbMonthGroup = {
  /** Stable key, e.g. 2026-03 */
  key: string;
  /** Header label, e.g. "Mar" or "Mar 2025" when the range spans years */
  label: string;
  /** Runs in this month, oldest → newest */
  activities: ActivitySummary[];
  /** Sum of distance in meters for the month subtitle */
  totalDistanceM: number;
};

/** YYYY-MM from an activity calendar date, or null when the date is missing */
export function shareThumbMonthKey(
  activity: ActivitySummary,
): string | null {
  const date = activity.calendarDate;
  if (!date || date.length < 7) return null;
  return date.slice(0, 7);
}

/** Oldest → newest so each mosaic reads left-to-right through the range */
export function orderShareThumbActivities(
  activities: ActivitySummary[],
): ActivitySummary[] {
  return [...activities].sort((a, b) => {
    const dateA = a.calendarDate ?? "";
    const dateB = b.calendarDate ?? "";
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return a.activityId - b.activityId;
  });
}

/**
 * Group by month when the mosaic would otherwise stack hundreds of courses
 * (a year of training). Single-month ranges stay as one grid.
 */
export function shouldGroupShareThumbsByMonth(
  activities: ActivitySummary[],
): boolean {
  const months = new Set<string>();
  for (const activity of activities) {
    const key = shareThumbMonthKey(activity);
    if (key) months.add(key);
  }
  return months.size >= SHARE_THUMB_MONTH_GROUP_MIN_MONTHS;
}

/** Header text for a YYYY-MM bucket */
function monthGroupLabel(monthKey: string, includeYear: boolean): string {
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  const name = SHORT_MONTHS[month - 1] ?? monthKey;
  return includeYear ? `${name} ${year}` : name;
}

/**
 * Bucket activities into calendar months, oldest month first.
 * Runs without a calendar date collect under an "Other" group at the end.
 */
export function groupShareThumbsByMonth(
  activities: ActivitySummary[],
): ShareThumbMonthGroup[] {
  const ordered = orderShareThumbActivities(activities);
  const buckets = new Map<string, ActivitySummary[]>();
  const undated: ActivitySummary[] = [];

  for (const activity of ordered) {
    const key = shareThumbMonthKey(activity);
    if (!key) {
      undated.push(activity);
      continue;
    }
    const list = buckets.get(key);
    if (list) list.push(activity);
    else buckets.set(key, [activity]);
  }

  const years = new Set(
    [...buckets.keys()].map((key) => key.slice(0, 4)),
  );
  const includeYear = years.size > 1;

  const groups: ShareThumbMonthGroup[] = [...buckets.entries()].map(
    ([key, monthActivities]) => ({
      key,
      label: monthGroupLabel(key, includeYear),
      activities: monthActivities,
      totalDistanceM: monthActivities.reduce(
        (sum, activity) => sum + (activity.distanceM ?? 0),
        0,
      ),
    }),
  );

  if (undated.length > 0) {
    groups.push({
      key: "other",
      label: "Other",
      activities: undated,
      totalDistanceM: undated.reduce(
        (sum, activity) => sum + (activity.distanceM ?? 0),
        0,
      ),
    });
  }

  return groups;
}

/**
 * Column count for a phone-width mosaic.
 * Grouped months always use 4 columns so sections line up. A single run
 * can fill the card; small ungrouped sets get fewer, larger cells.
 */
export function shareThumbColumnCount(
  count: number,
  groupedByMonth: boolean,
): number {
  if (groupedByMonth || count >= 7) return 4;
  if (count <= 1) return 1;
  if (count <= 2) return 2;
  return 3;
}
