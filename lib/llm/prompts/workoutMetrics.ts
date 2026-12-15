import type { ActivityDetail, ActivityLap } from "@/lib/activities";
import {
  formatCalories,
  formatDate,
  formatDistanceKm,
  formatDuration,
  formatElevation,
  formatHr,
  formatPace,
  formatPaceRange,
} from "@/lib/format";

/** Prefer stored FIT pace; fall back to distance/duration */
function getLapPace(lap: ActivityLap): number | null {
  if (lap.averagePaceSPerKm != null && lap.averagePaceSPerKm > 0) {
    return lap.averagePaceSPerKm;
  }
  if (lap.distanceM && lap.distanceM > 0 && lap.durationS != null) {
    return lap.durationS / (lap.distanceM / 1000);
  }
  return null;
}

/** Compact human-readable workout metrics for the coach analyse prompt */
export function buildWorkoutMetricsPrompt(
  activity: ActivityDetail,
  athleteNote?: string | null,
): string {
  const summaryLines = [
    `Activity: ${activity.activityName ?? "Untitled run"}`,
    `Date: ${formatDate(activity.calendarDate)}`,
    `Type: ${activity.activityTypeKey ?? "running"}`,
    `Event type: ${activity.eventType ?? "—"}`,
    `Distance: ${formatDistanceKm(activity.distanceM)}`,
    `Duration: ${formatDuration(activity.durationS)}`,
    `Avg pace: ${formatPace(activity.averagePaceSPerKm)}`,
    `Avg HR: ${formatHr(activity.averageHr)}`,
    `Max HR: ${formatHr(activity.maxHr)}`,
    `Calories: ${formatCalories(activity.calories)}`,
    `Elevation gain: ${formatElevation(activity.elevationGainM)}`,
    `Avg cadence: ${
      activity.averageRunningCadence != null
        ? `${Math.round(activity.averageRunningCadence)} spm`
        : "—"
    }`,
    `VO2 max: ${
      activity.vo2MaxValue != null ? activity.vo2MaxValue.toFixed(1) : "—"
    }`,
    `Training effect: ${activity.trainingEffectLabel ?? "—"}`,
    `Aerobic TE: ${activity.aerobicTrainingEffect ?? "—"}`,
    `Anaerobic TE: ${activity.anaerobicTrainingEffect ?? "—"}`,
    `Avg power: ${activity.averagePower ?? "—"}`,
    `Steps: ${activity.steps ?? "—"}`,
    `Location: ${activity.locationName ?? "—"}`,
  ];

  const lapLines =
    activity.laps.length === 0
      ? ["No lap data."]
      : activity.laps.map((lap) => {
          const intensity = lap.intensity ?? "unknown";
          return [
            `Lap ${lap.lapIndex + 1}`,
            `type=${intensity}`,
            `dist=${formatDistanceKm(lap.distanceM)}`,
            `time=${formatDuration(lap.durationS)}`,
            `pace=${formatPace(getLapPace(lap))}`,
            `avgHR=${formatHr(lap.averageHr)}`,
            `maxHR=${formatHr(lap.maxHr)}`,
            `cadence=${
              lap.averageCadence != null ? Math.round(lap.averageCadence) : "—"
            }`,
            `elev=${formatElevation(lap.elevationGainM)}`,
          ].join(" | ");
        });

  const comparison = activity.workoutComparison;
  const planLines = !comparison
    ? ["No structured workout plan linked."]
    : [
        `Workout plan: ${comparison.workoutName ?? "Unnamed workout"}`,
        ...comparison.steps.map((step, index) => {
          const label = step.name?.trim() || step.intensity || "step";
          return [
            `Step ${index + 1}`,
            `type=${label}`,
            `plannedDist=${formatDistanceKm(step.plannedDistanceM)}`,
            `actualDist=${formatDistanceKm(step.actualDistanceM)}`,
            `plannedPace=${formatPaceRange(
              step.plannedPaceSPerKmLow,
              step.plannedPaceSPerKmHigh,
            )}`,
            `actualPace=${formatPace(step.actualPaceSPerKm)}`,
            `paceInTarget=${
              step.paceInTarget == null
                ? "n/a"
                : step.paceInTarget
                  ? "yes"
                  : "no"
            }`,
          ].join(" | ");
        }),
      ];

  // Athlete observations when saved on the detail page
  const noteLines = athleteNote?.trim()
    ? ["", "Athlete note:", athleteNote.trim()]
    : [];

  return [
    "Summary metrics:",
    ...summaryLines,
    "",
    "Laps:",
    ...lapLines,
    "",
    "Plan vs actual:",
    ...planLines,
    ...noteLines,
  ].join("\n");
}
