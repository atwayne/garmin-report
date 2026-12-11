import {
  getDb,
  joinAssetPath,
  resolveFitsDir,
  resolveFitThumbnailsDir,
} from "./db";
import { getDailyWellnessSnapshot } from "./health";
import {
  buildWorkoutComparison,
  type WorkoutComparison,
  type WorkoutStep,
  type WorkoutStepComparison,
} from "./workoutCompare";

// Re-export comparison types for API / UI consumers
export type { WorkoutComparison, WorkoutStepComparison };

/** Activity type keys treated as "running" for this report */
export const RUNNING_TYPE_KEYS = [
  "running",
  "track_running",
  "trail_running",
] as const;

/** List-row shape returned by the activities API */
export type ActivitySummary = {
  activityId: number;
  activityName: string | null;
  activityTypeKey: string | null;
  /** Garmin event type (e.g. "race"); null when unset */
  eventType: string | null;
  calendarDate: string | null;
  startTimeLocal: string | null;
  distanceM: number | null;
  durationS: number | null;
  averagePaceSPerKm: number | null;
  averageHr: number | null;
  calories: number | null;
  elevationGainM: number | null;
  locationName: string | null;
  /** Garmin primary training-effect label (e.g. RECOVERY, TEMPO); null when unset */
  trainingEffectLabel: string | null;
  /** True when a course-shape SVG exists on disk for this activity */
  hasFitThumbnail: boolean;
};

/** Aggregated totals for a filtered date range */
export type ActivityTotals = {
  count: number;
  totalDistanceM: number;
  totalDurationS: number;
  totalCalories: number;
  totalElevationGainM: number;
  /** Distance-weighted average pace (s/km); null when no distance */
  avgPaceSPerKm: number | null;
  /** Average of activities that have HR; null when none */
  avgHr: number | null;
};

/** FIT lap row for the detail page (from activity_fit_laps) */
export type ActivityLap = {
  lapIndex: number;
  distanceM: number | null;
  durationS: number | null;
  averageSpeedMps: number | null;
  averagePaceSPerKm: number | null;
  averageHr: number | null;
  maxHr: number | null;
  averageCadence: number | null;
  elevationGainM: number | null;
  elevationLossM: number | null;
  /** e.g. warmup / interval / recovery / cooldown / active */
  intensity: string | null;
  /** Links executed lap → activity_workout_steps.step_index when present */
  wktStepIndex: number | null;
};

/** Full activity detail including optional FIT laps + plan comparison */
export type ActivityDetail = ActivitySummary & {
  maxHr: number | null;
  maxSpeedMps: number | null;
  averageRunningCadence: number | null;
  maxRunningCadence: number | null;
  aerobicTrainingEffect: number | null;
  anaerobicTrainingEffect: number | null;
  vo2MaxValue: number | null;
  averagePower: number | null;
  steps: number | null;
  averageStrideLengthM: number | null;
  laps: ActivityLap[];
  /** Null when no workout plan or laps do not link to steps */
  workoutComparison: WorkoutComparison | null;
  /** Overnight HRV (ms) for calendarDate; null when unavailable */
  hrvMs: number | null;
  /** Resting HR (bpm) for calendarDate; null when unavailable */
  restingHr: number | null;
};

/** Placeholder SQL for the IN (...) list of running types */
const RUNNING_IN_CLAUSE = RUNNING_TYPE_KEYS.map(() => "?").join(", ");

/** Optional race / distance / tag filters layered on the date range */
export type ActivityListFilters = {
  /** When true, only activities with event_type = 'race' */
  raceOnly?: boolean;
  /** Inclusive minimum distance in meters */
  minDistanceM?: number | null;
  /** Inclusive maximum distance in meters */
  maxDistanceM?: number | null;
  /**
   * When set, only these activity ids are returned.
   * Empty array means the tag filter matched nothing (return empty list).
   * Undefined means no tag filter is active.
   */
  activityIds?: number[] | null;
};

/**
 * Fetch running activities in an inclusive calendar_date range,
 * plus aggregated totals for the same filter.
 */
export function listRunningActivities(
  from: string,
  to: string,
  filters: ActivityListFilters = {},
): { activities: ActivitySummary[]; totals: ActivityTotals } {
  const db = getDb();

  // Build optional WHERE fragments so totals stay aligned with the list
  const conditions = [
    `activity_type_key IN (${RUNNING_IN_CLAUSE})`,
    "calendar_date >= ?",
    "calendar_date <= ?",
  ];
  const params: (string | number)[] = [...RUNNING_TYPE_KEYS, from, to];

  if (filters.raceOnly) {
    conditions.push("event_type = ?");
    params.push("race");
  }

  if (filters.minDistanceM != null && Number.isFinite(filters.minDistanceM)) {
    conditions.push("distance_m >= ?");
    params.push(filters.minDistanceM);
  }

  if (filters.maxDistanceM != null && Number.isFinite(filters.maxDistanceM)) {
    conditions.push("distance_m <= ?");
    params.push(filters.maxDistanceM);
  }

  // Tag filter resolves ids in training_plan.db; empty means no matches
  if (filters.activityIds != null) {
    if (filters.activityIds.length === 0) {
      return {
        activities: [],
        totals: computeTotals([]),
      };
    }
    const placeholders = filters.activityIds.map(() => "?").join(", ");
    conditions.push(`activity_id IN (${placeholders})`);
    params.push(...filters.activityIds);
  }

  const rows = db
    .prepare(
      `
      SELECT
        activity_id AS activityId,
        activity_name AS activityName,
        activity_type_key AS activityTypeKey,
        event_type AS eventType,
        calendar_date AS calendarDate,
        start_time_local AS startTimeLocal,
        distance_m AS distanceM,
        duration_s AS durationS,
        average_pace_s_per_km AS averagePaceSPerKm,
        average_hr AS averageHr,
        calories AS calories,
        elevation_gain_m AS elevationGainM,
        location_name AS locationName,
        training_effect_label AS trainingEffectLabel,
        fit_thumbnail_path AS fitThumbnailPath
      FROM activities
      WHERE ${conditions.join("\n        AND ")}
      ORDER BY calendar_date DESC, start_time_local DESC
      `,
    )
    .all(...params) as Array<
      Omit<ActivitySummary, "hasFitThumbnail"> & {
        fitThumbnailPath: string | null;
      }
    >;

  // Filename stays server-side; expose only a presence flag to clients
  const activities: ActivitySummary[] = rows.map(
    ({ fitThumbnailPath, ...activityFields }) => ({
      ...activityFields,
      hasFitThumbnail: Boolean(fitThumbnailPath?.trim()),
    }),
  );

  return {
    activities,
    totals: computeTotals(activities),
  };
}

/** Load one running activity and its FIT laps; returns null if not found */
export function getRunningActivity(
  activityId: number,
): ActivityDetail | null {
  const db = getDb();

  const row = db
    .prepare(
      `
      SELECT
        activity_id AS activityId,
        activity_name AS activityName,
        activity_type_key AS activityTypeKey,
        event_type AS eventType,
        calendar_date AS calendarDate,
        start_time_local AS startTimeLocal,
        distance_m AS distanceM,
        duration_s AS durationS,
        average_pace_s_per_km AS averagePaceSPerKm,
        average_hr AS averageHr,
        max_hr AS maxHr,
        calories AS calories,
        elevation_gain_m AS elevationGainM,
        max_speed_mps AS maxSpeedMps,
        average_running_cadence AS averageRunningCadence,
        max_running_cadence AS maxRunningCadence,
        aerobic_training_effect AS aerobicTrainingEffect,
        anaerobic_training_effect AS anaerobicTrainingEffect,
        training_effect_label AS trainingEffectLabel,
        vo2_max_value AS vo2MaxValue,
        average_power AS averagePower,
        steps AS steps,
        average_stride_length_m AS averageStrideLengthM,
        location_name AS locationName,
        fit_thumbnail_path AS fitThumbnailPath
      FROM activities
      WHERE activity_id = ?
        AND activity_type_key IN (${RUNNING_IN_CLAUSE})
      `,
    )
    .get(activityId, ...RUNNING_TYPE_KEYS) as
    | (Omit<
        ActivityDetail,
        "laps" | "workoutComparison" | "hasFitThumbnail" | "hrvMs" | "restingHr"
      > & {
        fitThumbnailPath: string | null;
      })
    | undefined;

  if (!row) return null;

  // Filename stays server-side; clients only get a presence flag
  const { fitThumbnailPath, ...activityFields } = row;
  const hasFitThumbnail = Boolean(fitThumbnailPath?.trim());

  // Day-of wellness labels keyed off the activity calendar date (issue #11)
  const wellness = activityFields.calendarDate
    ? getDailyWellnessSnapshot(activityFields.calendarDate)
    : { hrvMs: null, restingHr: null };

  // Executed laps from FIT analysis (activity_splits is deprecated)
  const laps = db
    .prepare(
      `
      SELECT
        lap_index AS lapIndex,
        distance_m AS distanceM,
        duration_s AS durationS,
        average_speed_mps AS averageSpeedMps,
        average_pace_s_per_km AS averagePaceSPerKm,
        average_hr AS averageHr,
        max_hr AS maxHr,
        average_cadence AS averageCadence,
        elevation_gain_m AS elevationGainM,
        elevation_loss_m AS elevationLossM,
        intensity AS intensity,
        wkt_step_index AS wktStepIndex
      FROM activity_fit_laps
      WHERE activity_id = ?
      ORDER BY lap_index ASC
      `,
    )
    .all(activityId) as ActivityLap[];

  // Workout header (name) when the activity was started from a structured plan
  const workout = db
    .prepare(
      `
      SELECT workout_name AS workoutName
      FROM activity_workouts
      WHERE activity_id = ?
      ORDER BY workout_index ASC
      LIMIT 1
      `,
    )
    .get(activityId) as { workoutName: string | null } | undefined;

  const workoutSteps = db
    .prepare(
      `
      SELECT
        step_index AS stepIndex,
        name AS name,
        intensity AS intensity,
        duration_type AS durationType,
        duration_value AS durationValue,
        target_type AS targetType,
        target_value AS targetValue,
        target_value_low AS targetValueLow,
        target_value_high AS targetValueHigh
      FROM activity_workout_steps
      WHERE activity_id = ?
      ORDER BY workout_index ASC, step_index ASC
      `,
    )
    .all(activityId) as WorkoutStep[];

  // Only populated when FIT laps link to prescribed steps via wkt_step_index
  const workoutComparison = buildWorkoutComparison(
    workout?.workoutName ?? null,
    workoutSteps,
    laps,
  );

  return {
    ...activityFields,
    hasFitThumbnail,
    laps,
    workoutComparison,
    hrvMs: wellness.hrvMs,
    restingHr: wellness.restingHr,
  };
}

/**
 * Resolve the on-disk course-shape SVG path for a running activity.
 * DB stores filename only; join with GARMIN_FIT_THUMBNAILS_DIR.
 * Returns null when missing from SQLite or not a running activity.
 */
export function getRunningActivityFitThumbnailPath(
  activityId: number,
): string | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT fit_thumbnail_path AS fitThumbnailPath
      FROM activities
      WHERE activity_id = ?
        AND activity_type_key IN (${RUNNING_IN_CLAUSE})
      `,
    )
    .get(activityId, ...RUNNING_TYPE_KEYS) as
    | { fitThumbnailPath: string | null }
    | undefined;

  return joinAssetPath(resolveFitThumbnailsDir(), row?.fitThumbnailPath);
}

/**
 * Resolve the on-disk FIT file path for a running activity.
 * DB stores filename only; join with GARMIN_FITS_DIR.
 * Returns null when missing from SQLite or not a running activity.
 */
export function getRunningActivityFitPath(
  activityId: number,
): string | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT fit_path AS fitPath
      FROM activities
      WHERE activity_id = ?
        AND activity_type_key IN (${RUNNING_IN_CLAUSE})
      `,
    )
    .get(activityId, ...RUNNING_TYPE_KEYS) as
    | { fitPath: string | null }
    | undefined;

  return joinAssetPath(resolveFitsDir(), row?.fitPath);
}

/** Build totals from a list of activity summaries */
function computeTotals(activities: ActivitySummary[]): ActivityTotals {
  let totalDistanceM = 0;
  let totalDurationS = 0;
  let totalCalories = 0;
  let totalElevationGainM = 0;
  let paceWeightedSum = 0;
  let paceDistance = 0;
  let hrSum = 0;
  let hrCount = 0;

  for (const a of activities) {
    const distance = a.distanceM ?? 0;
    const duration = a.durationS ?? 0;
    totalDistanceM += distance;
    totalDurationS += duration;
    totalCalories += a.calories ?? 0;
    totalElevationGainM += a.elevationGainM ?? 0;

    // Prefer stored pace; otherwise derive from distance + duration
    let pace = a.averagePaceSPerKm;
    if ((pace == null || pace <= 0) && distance > 0 && duration > 0) {
      pace = duration / (distance / 1000);
    }
    if (pace != null && pace > 0 && distance > 0) {
      paceWeightedSum += pace * distance;
      paceDistance += distance;
    }

    if (a.averageHr != null) {
      hrSum += a.averageHr;
      hrCount += 1;
    }
  }

  return {
    count: activities.length,
    totalDistanceM,
    totalDurationS,
    totalCalories,
    totalElevationGainM,
    avgPaceSPerKm: paceDistance > 0 ? paceWeightedSum / paceDistance : null,
    avgHr: hrCount > 0 ? hrSum / hrCount : null,
  };
}

/** Validate YYYY-MM-DD query params */
export function isValidDateParam(value: string | null): value is string {
  if (!value) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * Sum recorded running distance (meters) for an inclusive calendar range.
 * Ignores list filters so goal progress stays tied to all running workouts.
 */
export function getRunningDistanceForRange(from: string, to: string): number {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT COALESCE(SUM(distance_m), 0) AS totalDistanceM
      FROM activities
      WHERE activity_type_key IN (${RUNNING_IN_CLAUSE})
        AND calendar_date >= ?
        AND calendar_date <= ?
      `,
    )
    .get(...RUNNING_TYPE_KEYS, from, to) as
    | { totalDistanceM: number | null }
    | undefined;

  const total = row?.totalDistanceM;
  return total != null && Number.isFinite(total) ? total : 0;
}

/**
 * Earliest and latest calendar_date among running activities.
 * Returns null when the table has no matching rows.
 */
export function getRunningActivityDateBounds(): {
  from: string;
  to: string;
} | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        MIN(calendar_date) AS fromDate,
        MAX(calendar_date) AS toDate
      FROM activities
      WHERE activity_type_key IN (${RUNNING_IN_CLAUSE})
        AND calendar_date IS NOT NULL
      `,
    )
    .get(...RUNNING_TYPE_KEYS) as
    | { fromDate: string | null; toDate: string | null }
    | undefined;

  if (!row?.fromDate || !row?.toDate) return null;
  return { from: row.fromDate, to: row.toDate };
}
