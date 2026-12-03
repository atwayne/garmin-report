import { getDb } from "./db";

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
  calendarDate: string | null;
  startTimeLocal: string | null;
  distanceM: number | null;
  durationS: number | null;
  averagePaceSPerKm: number | null;
  averageHr: number | null;
  calories: number | null;
  elevationGainM: number | null;
  locationName: string | null;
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

/** Split row for the detail page */
export type ActivitySplit = {
  splitIndex: number;
  distanceM: number | null;
  durationS: number | null;
  elevationGainM: number | null;
  averageSpeedMps: number | null;
  averageHr: number | null;
  maxHr: number | null;
  averageCadence: number | null;
};

/** Full activity detail including optional splits */
export type ActivityDetail = ActivitySummary & {
  maxHr: number | null;
  maxSpeedMps: number | null;
  averageRunningCadence: number | null;
  maxRunningCadence: number | null;
  aerobicTrainingEffect: number | null;
  anaerobicTrainingEffect: number | null;
  trainingEffectLabel: string | null;
  vo2MaxValue: number | null;
  averagePower: number | null;
  steps: number | null;
  averageStrideLengthM: number | null;
  splits: ActivitySplit[];
};

/** Placeholder SQL for the IN (...) list of running types */
const RUNNING_IN_CLAUSE = RUNNING_TYPE_KEYS.map(() => "?").join(", ");

/**
 * Fetch running activities in an inclusive calendar_date range,
 * plus aggregated totals for the same filter.
 */
export function listRunningActivities(
  from: string,
  to: string,
): { activities: ActivitySummary[]; totals: ActivityTotals } {
  const db = getDb();

  const rows = db
    .prepare(
      `
      SELECT
        activity_id AS activityId,
        activity_name AS activityName,
        activity_type_key AS activityTypeKey,
        calendar_date AS calendarDate,
        start_time_local AS startTimeLocal,
        distance_m AS distanceM,
        duration_s AS durationS,
        average_pace_s_per_km AS averagePaceSPerKm,
        average_hr AS averageHr,
        calories AS calories,
        elevation_gain_m AS elevationGainM,
        location_name AS locationName
      FROM activities
      WHERE activity_type_key IN (${RUNNING_IN_CLAUSE})
        AND calendar_date >= ?
        AND calendar_date <= ?
      ORDER BY calendar_date DESC, start_time_local DESC
      `,
    )
    .all(...RUNNING_TYPE_KEYS, from, to) as ActivitySummary[];

  return {
    activities: rows,
    totals: computeTotals(rows),
  };
}

/** Load one running activity and its splits; returns null if not found */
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
        location_name AS locationName
      FROM activities
      WHERE activity_id = ?
        AND activity_type_key IN (${RUNNING_IN_CLAUSE})
      `,
    )
    .get(activityId, ...RUNNING_TYPE_KEYS) as
    | Omit<ActivityDetail, "splits">
    | undefined;

  if (!row) return null;

  const splits = db
    .prepare(
      `
      SELECT
        split_index AS splitIndex,
        distance_m AS distanceM,
        duration_s AS durationS,
        elevation_gain_m AS elevationGainM,
        average_speed_mps AS averageSpeedMps,
        average_hr AS averageHr,
        max_hr AS maxHr,
        average_cadence AS averageCadence
      FROM activity_splits
      WHERE activity_id = ?
      ORDER BY split_index ASC
      `,
    )
    .all(activityId) as ActivitySplit[];

  return { ...row, splits };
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
