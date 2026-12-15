"use client";

import type { WorkoutStepComparison } from "@/lib/activities";
import {
  formatDistanceKm,
  formatPace,
  formatPaceRange,
} from "@/lib/format";
import { formatLapIntensity } from "@/lib/laps";

type WorkoutCompareRowProps = {
  step: WorkoutStepComparison;
  /** 1-based index in the currently visible filtered list */
  displayIndex: number;
};

/** One plan-vs-actual comparison row (single executed interval) */
export function WorkoutCompareRow({
  step,
  displayIndex,
}: WorkoutCompareRowProps) {
  const typeLabel = step.name?.trim()
    ? step.name
    : formatLapIntensity(step.intensity);
  const paceClass =
    step.paceInTarget == null
      ? undefined
      : step.paceInTarget
        ? "workout-compare__pace--in"
        : "workout-compare__pace--out";

  return (
    <tr>
      <td>{displayIndex}</td>
      <td>{typeLabel}</td>
      <td>{formatDistanceKm(step.plannedDistanceM)}</td>
      <td>{formatDistanceKm(step.actualDistanceM)}</td>
      <td>
        {formatPaceRange(
          step.plannedPaceSPerKmLow,
          step.plannedPaceSPerKmHigh,
        )}
      </td>
      <td className={paceClass}>{formatPace(step.actualPaceSPerKm)}</td>
    </tr>
  );
}
