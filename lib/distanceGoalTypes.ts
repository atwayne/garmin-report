/**
 * Per-period running distance goals (weekly Mon–Sun and calendar months).
 * Targets live in training_plan.db; actuals come from garmin.db.
 */

/** Supported goal period kinds */
export type DistanceGoalKind = "week" | "month";

/** Metadata for UI labels */
export type DistanceGoalKindDefinition = {
  id: DistanceGoalKind;
  label: string;
  unitHint: string;
};

/** Ordered kinds for Goals-module distance subsections */
export const DISTANCE_GOAL_KINDS: DistanceGoalKindDefinition[] = [
  { id: "week", label: "Weekly distance goal", unitHint: "km this week" },
  { id: "month", label: "Monthly distance goal", unitHint: "km this month" },
];
/** Type guard for values from query strings / JSON */
export function isDistanceGoalKind(value: string): value is DistanceGoalKind {
  return value === "week" || value === "month";
}

/** API payload for one period goal + progress */
export type DistanceGoalProgress = {
  kind: DistanceGoalKind;
  /** Canonical period start (Monday or 1st of month) YYYY-MM-DD */
  start: string;
  /** Inclusive period end YYYY-MM-DD */
  end: string;
  /** Target in meters; null when no goal is set for this period */
  targetDistanceM: number | null;
  /** Completed running distance in meters for the full period */
  actualDistanceM: number;
  /** False when the period has already ended (past goals are read-only) */
  editable: boolean;
};

/** Convert a km form value into meters for storage */
export function kmToMeters(km: number): number {
  return km * 1000;
}

/** Convert stored meters into km for the goal form (two decimals) */
export function metersToGoalKm(meters: number): string {
  return (meters / 1000).toFixed(2);
}

/** Progress percent; null when no goal is set */
export function distanceGoalPercent(
  actualDistanceM: number,
  targetDistanceM: number | null,
): number | null {
  if (targetDistanceM == null || targetDistanceM <= 0) return null;
  return (actualDistanceM / targetDistanceM) * 100;
}
