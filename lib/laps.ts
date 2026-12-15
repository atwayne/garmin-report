import type { ActivityLap } from "@/lib/activities";

/** "all" shows every lap; other values are lowercase FIT intensity keys */
export type LapTypeFilterId = "all" | string;

/** Title-case FIT intensity labels for the laps table / cards */
export function formatLapIntensity(
  intensity: string | null | undefined,
): string {
  if (!intensity) return "—";
  return intensity.charAt(0).toUpperCase() + intensity.slice(1).toLowerCase();
}

/** Prefer stored FIT pace; fall back to distance/duration */
export function getLapPace(lap: ActivityLap): number | null {
  if (lap.averagePaceSPerKm != null && lap.averagePaceSPerKm > 0) {
    return lap.averagePaceSPerKm;
  }
  if (lap.distanceM && lap.distanceM > 0 && lap.durationS != null) {
    return lap.durationS / (lap.distanceM / 1000);
  }
  return null;
}

/** Unique intensity values present on this activity's laps, first-seen order */
export function uniqueLapIntensities(laps: ActivityLap[]): string[] {
  const seen = new Set<string>();
  const types: string[] = [];
  for (const lap of laps) {
    const intensity = lap.intensity?.trim().toLowerCase();
    if (!intensity || seen.has(intensity)) continue;
    seen.add(intensity);
    types.push(intensity);
  }
  return types;
}

/** Whether a lap matches the active type filter */
export function matchesLapTypeFilter(
  lap: ActivityLap,
  filter: LapTypeFilterId,
): boolean {
  if (filter === "all") return true;
  return (lap.intensity ?? "").toLowerCase() === filter;
}

/** Fastest lap across the activity (lowest positive pace); null when none */
export function findFastestLapIndex(
  laps: ActivityLap[],
): number | null {
  let bestIndex: number | null = null;
  let bestPace = Number.POSITIVE_INFINITY;
  for (const lap of laps) {
    const pace = getLapPace(lap);
    if (pace != null && pace > 0 && pace < bestPace) {
      bestPace = pace;
      bestIndex = lap.lapIndex;
    }
  }
  return bestIndex;
}
