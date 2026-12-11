import { getPlanDb } from "@/lib/planDb";
import type { DistanceGoalKind } from "@/lib/distanceGoalTypes";

/** Row shape for the distance_goals table */
type DistanceGoalRow = {
  period_kind: string;
  period_start: string;
  target_distance_m: number;
  updated_at: string;
};

/** Load the stored target for one period, or null when unset */
export function getDistanceGoalTarget(
  kind: DistanceGoalKind,
  periodStart: string,
): number | null {
  const db = getPlanDb();
  const row = db
    .prepare(
      `SELECT target_distance_m
       FROM distance_goals
       WHERE period_kind = ? AND period_start = ?`,
    )
    .get(kind, periodStart.trim()) as
    | Pick<DistanceGoalRow, "target_distance_m">
    | undefined;

  const value = row?.target_distance_m;
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

/**
 * Map of period_start → target meters for every stored goal of `kind`.
 * Used by the training log to overlay weekly progress without N+1 fetches.
 */
export function listDistanceGoalTargets(
  kind: DistanceGoalKind,
): Map<string, number> {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT period_start, target_distance_m
       FROM distance_goals
       WHERE period_kind = ?`,
    )
    .all(kind) as Array<
    Pick<DistanceGoalRow, "period_start" | "target_distance_m">
  >;

  const targets = new Map<string, number>();
  for (const row of rows) {
    const value = row.target_distance_m;
    if (value == null || !Number.isFinite(value) || value <= 0) continue;
    targets.set(row.period_start, value);
  }
  return targets;
}

/**
 * Create or replace the target for one period.
 * Only the addressed (kind, start) row is touched.
 */
export function upsertDistanceGoal(
  kind: DistanceGoalKind,
  periodStart: string,
  targetDistanceM: number,
): number {
  const db = getPlanDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO distance_goals (
       period_kind, period_start, target_distance_m, updated_at
     ) VALUES (?, ?, ?, ?)
     ON CONFLICT(period_kind, period_start) DO UPDATE SET
       target_distance_m = excluded.target_distance_m,
       updated_at = excluded.updated_at`,
  ).run(kind, periodStart.trim(), targetDistanceM, now);

  return targetDistanceM;
}
