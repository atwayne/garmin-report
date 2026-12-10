/**
 * Course thumbnail styling (issue #12)
 *
 * Previous behavior (before this change):
 * - Detail page (`.course-thumb`): solid `var(--bg)` background; course stroke
 *   `var(--text)` and mark stroke `var(--text-muted)` for every activity —
 *   no category differentiation.
 * - Share mosaic (`.share-card__thumb-cell`): background tinted by distance
 *   band (<7 km light / 7–21 km neutral / >21 km long); strokes mostly
 *   `var(--text)`, with a lighter stroke on long-run cells. Races had no
 *   dedicated style.
 *
 * New behavior:
 * - One shared background (`var(--bg)`) on every course-thumbnail surface.
 * - Stroke color is driven by category: race, long, short, or normal.
 */

/** Short-run upper bound (exclusive of mid/normal) in meters */
export const COURSE_SHORT_MAX_M = 7_000;

/** Long-run lower bound (inclusive) in meters */
export const COURSE_LONG_MIN_M = 21_000;

/** Category that maps to a CSS stroke modifier on course thumbnails */
export type CourseThumbnailCategory = "race" | "long" | "short" | "normal";

type CourseThumbnailCategoryInput = {
  /** Garmin event type; "race" wins over distance bands */
  eventType?: string | null;
  /** Activity distance in meters */
  distanceM?: number | null;
};

/**
 * Resolve the thumbnail category for an activity.
 * Priority: race → long (>=21 km) → short (<7 km) → normal.
 */
export function getCourseThumbnailCategory(
  activity: CourseThumbnailCategoryInput,
): CourseThumbnailCategory {
  if (activity.eventType === "race") return "race";

  const meters = activity.distanceM ?? 0;
  if (meters >= COURSE_LONG_MIN_M) return "long";
  if (meters > 0 && meters < COURSE_SHORT_MAX_M) return "short";
  return "normal";
}
