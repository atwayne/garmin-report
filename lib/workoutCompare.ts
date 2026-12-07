import type { ActivityLap } from "./activities";

/** Known workout step duration kinds from Garmin Personal API */
export const WORKOUT_DURATION_TYPES = {
  TIME: "TIME",
  DISTANCE: "DISTANCE",
  OPEN: "OPEN",
  REPEAT_UNTIL_STEPS_CMPLT: "REPEAT_UNTIL_STEPS_CMPLT",
} as const;

export type WorkoutDurationType =
  (typeof WORKOUT_DURATION_TYPES)[keyof typeof WORKOUT_DURATION_TYPES];

/** Known workout step target kinds */
export const WORKOUT_TARGET_TYPES = {
  SPEED: "SPEED",
  OPEN: "OPEN",
  HEART_RATE: "HEART_RATE",
} as const;

export type WorkoutTargetType =
  (typeof WORKOUT_TARGET_TYPES)[keyof typeof WORKOUT_TARGET_TYPES];

/**
 * Intensities treated as work intervals in plan-vs-actual.
 * Garmin plans often label hard reps as ACTIVE rather than INTERVAL.
 */
export const INTERVAL_WORK_INTENSITIES = {
  interval: "interval",
  active: "active",
} as const;

/** Soft / non-work intensities hidden by the default intervals-only filter */
export const NON_INTERVAL_INTENSITIES = {
  warmup: "warmup",
  recovery: "recovery",
  rest: "rest",
  cooldown: "cooldown",
} as const;

/** True when intensity is a work interval (interval or active) */
export function isIntervalWorkIntensity(
  intensity: string | null | undefined,
): boolean {
  const key = intensity?.trim().toLowerCase();
  if (!key) return false;
  return key in INTERVAL_WORK_INTENSITIES;
}

/** Raw prescribed step row from activity_workout_steps */
export type WorkoutStep = {
  stepIndex: number;
  name: string | null;
  intensity: string | null;
  durationType: string | null;
  durationValue: number | null;
  targetType: string | null;
  targetValue: number | null;
  targetValueLow: number | null;
  targetValueHigh: number | null;
};

/** One executed interval compared to its prescribed step */
export type WorkoutStepComparison = {
  /** 0-based order among comparable executed intervals */
  executionIndex: number;
  /** Prescribed step this interval linked to */
  stepIndex: number;
  name: string | null;
  intensity: string | null;
  plannedDistanceM: number | null;
  actualDistanceM: number | null;
  /** Planned pace band (s/km); equal when target is a single speed */
  plannedPaceSPerKmLow: number | null;
  plannedPaceSPerKmHigh: number | null;
  actualPaceSPerKm: number | null;
  /** True when actual pace sits inside the planned SPEED band */
  paceInTarget: boolean | null;
};

/** Workout plan comparison payload attached to activity detail */
export type WorkoutComparison = {
  workoutName: string | null;
  steps: WorkoutStepComparison[];
};

/** Lap fields needed to segment actuals against a plan step */
export type LapForCompare = Pick<
  ActivityLap,
  "lapIndex" | "distanceM" | "durationS" | "averagePaceSPerKm" | "intensity"
> & {
  wktStepIndex: number | null;
};

/** Convert SPEED target m/s → seconds per km */
export function speedMpsToPaceSPerKm(
  speedMps: number | null | undefined,
): number | null {
  if (speedMps == null || !Number.isFinite(speedMps) || speedMps <= 0) {
    return null;
  }
  return 1000 / speedMps;
}

/** Prefer stored FIT pace; fall back to distance/duration */
function lapPaceSPerKm(lap: LapForCompare): number | null {
  if (lap.averagePaceSPerKm != null && lap.averagePaceSPerKm > 0) {
    return lap.averagePaceSPerKm;
  }
  if (lap.distanceM && lap.distanceM > 0 && lap.durationS != null) {
    return lap.durationS / (lap.distanceM / 1000);
  }
  return null;
}

/** Distance-weighted average pace across laps in one executed interval */
function weightedAveragePace(laps: LapForCompare[]): number | null {
  let paceSum = 0;
  let distanceSum = 0;
  let paceOnlySum = 0;
  let paceOnlyCount = 0;

  for (const lap of laps) {
    const pace = lapPaceSPerKm(lap);
    if (pace == null || pace <= 0) continue;
    const distance = lap.distanceM ?? 0;
    if (distance > 0) {
      paceSum += pace * distance;
      distanceSum += distance;
    } else {
      paceOnlySum += pace;
      paceOnlyCount += 1;
    }
  }

  if (distanceSum > 0) return paceSum / distanceSum;
  if (paceOnlyCount > 0) return paceOnlySum / paceOnlyCount;
  return null;
}

/** Whether this step is a repeat control node (not an executable prescription) */
function isRepeatStep(step: WorkoutStep): boolean {
  return step.durationType === WORKOUT_DURATION_TYPES.REPEAT_UNTIL_STEPS_CMPLT;
}

/** Build planned pace band from SPEED targets (m/s → s/km) */
function plannedPaceBand(step: WorkoutStep): {
  low: number | null;
  high: number | null;
} {
  if (step.targetType !== WORKOUT_TARGET_TYPES.SPEED) {
    return { low: null, high: null };
  }

  const paceFromLow = speedMpsToPaceSPerKm(step.targetValueLow);
  const paceFromHigh = speedMpsToPaceSPerKm(step.targetValueHigh);

  // Faster speed → lower s/km; keep low <= high in pace space
  if (paceFromLow != null && paceFromHigh != null) {
    return {
      low: Math.min(paceFromLow, paceFromHigh),
      high: Math.max(paceFromLow, paceFromHigh),
    };
  }

  return { low: paceFromLow ?? paceFromHigh, high: paceFromHigh ?? paceFromLow };
}

/** True when actual pace sits inside the planned band (tiny float tolerance) */
function isPaceInTarget(
  actualPace: number | null,
  low: number | null,
  high: number | null,
): boolean | null {
  if (actualPace == null || low == null || high == null) return null;
  const tolerance = 0.5; // half-second /km
  return actualPace >= low - tolerance && actualPace <= high + tolerance;
}

/**
 * Group consecutive FIT laps that share the same workout step.
 * Auto-laps that chop one step stay in one segment; interleaved
 * interval/recovery reps become separate segments.
 */
function segmentExecutedIntervals(laps: LapForCompare[]): LapForCompare[][] {
  const segments: LapForCompare[][] = [];
  let current: LapForCompare[] = [];
  let currentKey: string | null = null;

  for (const lap of laps) {
    if (lap.wktStepIndex == null) {
      // Break any open segment when an unlinked lap appears
      if (current.length > 0) {
        segments.push(current);
        current = [];
        currentKey = null;
      }
      continue;
    }

    const intensity = (lap.intensity ?? "").toLowerCase();
    const key = `${lap.wktStepIndex}|${intensity}`;

    if (currentKey === key) {
      current.push(lap);
      continue;
    }

    if (current.length > 0) {
      segments.push(current);
    }
    current = [lap];
    currentKey = key;
  }

  if (current.length > 0) {
    segments.push(current);
  }

  return segments;
}

/**
 * Build one plan-vs-actual row per executed interval (not grouped by step).
 * Returns null when the activity has no usable matched prescription.
 */
export function buildWorkoutComparison(
  workoutName: string | null,
  steps: WorkoutStep[],
  laps: LapForCompare[],
): WorkoutComparison | null {
  if (steps.length === 0) return null;

  const stepsByIndex = new Map<number, WorkoutStep>();
  for (const step of steps) {
    if (isRepeatStep(step)) continue;
    stepsByIndex.set(step.stepIndex, step);
  }

  const segments = segmentExecutedIntervals(laps);
  if (segments.length === 0) return null;

  const comparisons: WorkoutStepComparison[] = [];

  for (const segment of segments) {
    const wktStepIndex = segment[0]?.wktStepIndex;
    if (wktStepIndex == null) continue;

    const step = stepsByIndex.get(wktStepIndex);
    if (!step) continue;

    const { low: plannedPaceLow, high: plannedPaceHigh } = plannedPaceBand(step);

    // Single-rep planned distance (each executed interval compared on its own)
    const plannedDistanceM =
      step.durationType === WORKOUT_DURATION_TYPES.DISTANCE &&
      step.durationValue != null &&
      step.durationValue > 0
        ? step.durationValue
        : null;

    // Skip intervals with nothing planned to compare (e.g. open warmup)
    if (plannedDistanceM == null && plannedPaceLow == null) {
      continue;
    }

    const actualDistanceM = segment.reduce(
      (sum, lap) => sum + (lap.distanceM ?? 0),
      0,
    );
    const actualPaceSPerKm = weightedAveragePace(segment);

    comparisons.push({
      executionIndex: comparisons.length,
      stepIndex: step.stepIndex,
      name: step.name,
      intensity: step.intensity ?? segment[0]?.intensity ?? null,
      plannedDistanceM,
      actualDistanceM: actualDistanceM > 0 ? actualDistanceM : null,
      plannedPaceSPerKmLow: plannedPaceLow,
      plannedPaceSPerKmHigh: plannedPaceHigh,
      actualPaceSPerKm,
      paceInTarget: isPaceInTarget(
        actualPaceSPerKm,
        plannedPaceLow,
        plannedPaceHigh,
      ),
    });
  }

  if (comparisons.length === 0) return null;

  return { workoutName, steps: comparisons };
}
