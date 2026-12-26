import {
  RUNNING_TYPE_KEYS,
  type ActivityLap,
} from "@/lib/activities";
import { getDb } from "@/lib/db";
import {
  getActivityNotes,
  getActivityPlanDates,
  getPlanDay,
} from "@/lib/planDb";
import {
  isIntervalWorkIntensity,
  WORKOUT_DURATION_TYPES,
  type WorkoutStep,
} from "@/lib/workoutCompare";

/** Placeholder SQL for the IN (...) list of running types */
const RUNNING_IN_CLAUSE = RUNNING_TYPE_KEYS.map(() => "?").join(", ");

/** Compact running fields pulled from activities.summary_json */
type SummaryRunningMetrics = {
  distanceM: number | null;
  averageHr: number | null;
  trainingLoad: number | null;
};

/** One consecutive executed segment for a workout step */
type ExecutedSegment = {
  stepIndex: number;
  intensity: string;
  distanceM: number;
  durationS: number;
  /** Accumulators used to finish a distance-weighted pace */
  paceWeightedSum: number;
  paceDistanceSum: number;
  /** Distance-weighted pace (s/km); null when unknown */
  paceSPerKm: number | null;
};

/** Activity row needed to format one LLM workout line */
export type WorkoutLineRow = {
  activityId: number;
  activityName: string | null;
  calendarDate: string | null;
  distanceM: number | null;
  durationS: number | null;
  averagePaceSPerKm: number | null;
  averageHr: number | null;
  eventType: string | null;
  summaryJson: string | null;
};

/** One formatted recent run for UI lists and LLM prompts */
export type RecentWorkoutSummary = {
  activityId: number;
  calendarDate: string | null;
  activityName: string;
  /** Compact metrics / structure clause (the part after `|`) */
  detail: string;
  /** Full LLM-style bullet matching formatWorkoutLine */
  line: string;
};

/** Optional filters when formatting recent workouts for LLM prompts */
export type FormatRecentWorkoutsOptions = {
  /** Drop these activity ids (e.g. the workout currently under analysis) */
  excludeActivityIds?: number[];
  /** Prefix each bullet with activityId so a coach agent can open the run */
  includeActivityIds?: boolean;
};

/**
 * Compact recorded-run lines for the LLM over an inclusive date range.
 * Structured Garmin workouts get a warmup / reps / cooldown summary;
 * everything else falls back to basic distance / pace / HR / load.
 */
export function formatRecentWorkouts(
  from: string,
  to: string,
  options?: FormatRecentWorkoutsOptions,
): string {
  const exclude = new Set(options?.excludeActivityIds ?? []);
  const summaries = listRecentWorkoutSummaries(from, to).filter(
    (summary) => !exclude.has(summary.activityId),
  );
  if (summaries.length === 0) {
    return `No recorded running workouts between ${from} and ${to}.`;
  }

  const activityIds = summaries.map((summary) => summary.activityId);
  // Attach saved athlete notes so multi-workout coach/plan prompts keep feel context
  const notesByActivity = getActivityNotes(activityIds);
  // Attach scheduled-plan links when the athlete associated a plan day
  const planDatesByActivity = getActivityPlanDates(activityIds);

  return [
    `Recorded running workouts ${from} → ${to} (${summaries.length}):`,
    ...summaries.map((summary) => {
      const extras: string[] = [];
      const plannedDate = planDatesByActivity.get(summary.activityId);
      if (plannedDate) {
        const plan = getPlanDay(plannedDate);
        const label = plan?.title?.trim()
          ? `${plan.title.trim()} (${plannedDate})`
          : plannedDate;
        extras.push(`  Planned: ${label}`);
      }
      const note = notesByActivity.get(summary.activityId);
      if (note) {
        // Keep the compact bullet, then a nested athlete-note line
        extras.push(`  Athlete note: ${note}`);
      }
      // Agent tools need the id so a later get_workout call can open the run
      const line = options?.includeActivityIds
        ? summary.line.replace(
            /^- /,
            `- activityId=${summary.activityId} `,
          )
        : summary.line;
      if (extras.length === 0) return line;
      return `${line}\n${extras.join("\n")}`;
    }),
  ].join("\n");
}

/**
 * Structured recent-run summaries for LLM prompts.
 * Uses the same description logic as formatRecentWorkouts / formatWorkoutLine.
 */
export function listRecentWorkoutSummaries(
  from: string,
  to: string,
): RecentWorkoutSummary[] {
  const rows = listRunningWorkoutRows(from, to);
  if (rows.length === 0) return [];

  const activityIds = rows.map((row) => row.activityId);
  const stepsByActivity = loadWorkoutStepsByActivity(activityIds);
  const lapsByActivity = loadFitLapsByActivity(activityIds);

  return rows.map((row) => {
    const activityName = row.activityName?.trim() || "Untitled run";
    const detail = buildWorkoutDetail(
      row,
      stepsByActivity.get(row.activityId) ?? [],
      lapsByActivity.get(row.activityId) ?? [],
    );
    const date = row.calendarDate ?? "unknown-date";
    return {
      activityId: row.activityId,
      calendarDate: row.calendarDate,
      activityName,
      detail,
      line: `- ${date}: ${activityName} | ${detail}`,
    };
  });
}

/**
 * Format a single activity as one compact bullet for plan / coach prompts.
 * Reusable outside the last-7-days refresh path.
 */
export function formatWorkoutLine(
  row: WorkoutLineRow,
  steps: WorkoutStep[],
  laps: Array<
    Pick<
      ActivityLap,
      | "lapIndex"
      | "distanceM"
      | "durationS"
      | "averagePaceSPerKm"
      | "intensity"
      | "wktStepIndex"
    >
  >,
): string {
  const name = row.activityName?.trim() || "Untitled run";
  const date = row.calendarDate ?? "unknown-date";
  return `- ${date}: ${name} | ${buildWorkoutDetail(row, steps, laps)}`;
}

/**
 * Build the compact detail clause shared by LLM lines and the plan UI.
 * Structured sessions get warmup / reps / cooldown; others get basics.
 */
function buildWorkoutDetail(
  row: WorkoutLineRow,
  steps: WorkoutStep[],
  laps: Array<
    Pick<
      ActivityLap,
      | "lapIndex"
      | "distanceM"
      | "durationS"
      | "averagePaceSPerKm"
      | "intensity"
      | "wktStepIndex"
    >
  >,
): string {
  const summary = parseSummaryRunningMetrics(row.summaryJson);
  const distanceM = summary.distanceM ?? row.distanceM;
  const averageHr = summary.averageHr ?? row.averageHr;
  const load = summary.trainingLoad;

  const structure = buildStructureSummary(steps, laps);
  if (structure) {
    const totals = [
      `total ${formatCompactKm(distanceM)}`,
      averageHr != null ? `avg HR${Math.round(averageHr)}` : null,
      load != null ? `load ${Math.round(load)}` : null,
    ]
      .filter(Boolean)
      .join(", ");
    return `${structure}, ${totals}`;
  }

  // Non-structured run: keep the classic basic metrics only
  return [
    `dist ${formatCompactKm(distanceM)}`,
    `pace ${formatCompactPace(row.averagePaceSPerKm)}`,
    averageHr != null ? `avg HR${Math.round(averageHr)}` : null,
    load != null ? `load ${Math.round(load)}` : null,
    // Skip Garmin's default "uncategorized" noise; keep race / special events
    row.eventType && row.eventType !== "uncategorized"
      ? `event=${row.eventType}`
      : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** List running activities in range with summary_json for load / HR */
function listRunningWorkoutRows(from: string, to: string): WorkoutLineRow[] {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        activity_id AS activityId,
        activity_name AS activityName,
        calendar_date AS calendarDate,
        distance_m AS distanceM,
        duration_s AS durationS,
        average_pace_s_per_km AS averagePaceSPerKm,
        average_hr AS averageHr,
        event_type AS eventType,
        summary_json AS summaryJson
      FROM activities
      WHERE activity_type_key IN (${RUNNING_IN_CLAUSE})
        AND calendar_date >= ?
        AND calendar_date <= ?
      ORDER BY calendar_date DESC, start_time_local DESC
      `,
    )
    .all(...RUNNING_TYPE_KEYS, from, to) as WorkoutLineRow[];
}

/** Batch-load prescribed steps for many activities */
function loadWorkoutStepsByActivity(
  activityIds: number[],
): Map<number, WorkoutStep[]> {
  const result = new Map<number, WorkoutStep[]>();
  if (activityIds.length === 0) return result;

  const db = getDb();
  const placeholders = activityIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `
      SELECT
        activity_id AS activityId,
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
      WHERE activity_id IN (${placeholders})
      ORDER BY activity_id ASC, workout_index ASC, step_index ASC
      `,
    )
    .all(...activityIds) as Array<WorkoutStep & { activityId: number }>;

  for (const row of rows) {
    const { activityId, ...step } = row;
    const list = result.get(activityId) ?? [];
    list.push(step);
    result.set(activityId, list);
  }
  return result;
}

/** Batch-load FIT laps for many activities */
function loadFitLapsByActivity(
  activityIds: number[],
): Map<number, ActivityLap[]> {
  const result = new Map<number, ActivityLap[]>();
  if (activityIds.length === 0) return result;

  const db = getDb();
  const placeholders = activityIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `
      SELECT
        activity_id AS activityId,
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
      WHERE activity_id IN (${placeholders})
      ORDER BY activity_id ASC, lap_index ASC
      `,
    )
    .all(...activityIds) as Array<ActivityLap & { activityId: number }>;

  for (const row of rows) {
    const { activityId, ...lap } = row;
    const list = result.get(activityId) ?? [];
    list.push(lap);
    result.set(activityId, list);
  }
  return result;
}

/**
 * Pull only the running totals we surface in workout lines from summary_json.
 * Ignores dive / manufacturer / geo noise in the same blob.
 */
function parseSummaryRunningMetrics(
  summaryJson: string | null,
): SummaryRunningMetrics {
  if (!summaryJson?.trim()) {
    return { distanceM: null, averageHr: null, trainingLoad: null };
  }

  try {
    const parsed = JSON.parse(summaryJson) as Record<string, unknown>;
    return {
      distanceM: asFiniteNumber(parsed.distance),
      averageHr: asFiniteNumber(parsed.averageHR),
      trainingLoad: asFiniteNumber(parsed.activityTrainingLoad),
    };
  } catch {
    return { distanceM: null, averageHr: null, trainingLoad: null };
  }
}

/**
 * True when the prescribed steps look like a multi-part structured session.
 * A single INTERVAL/ACTIVE timed block (common on easy "Base" runs) stays basic.
 */
function looksStructured(steps: WorkoutStep[]): boolean {
  if (steps.length === 0) return false;

  // Explicit repeat groups are always structured (tempo / sprint / reps)
  if (steps.some((step) => isRepeatStep(step))) return true;

  const executable = steps.filter((step) => !isRepeatStep(step));
  if (executable.length < 2) return false;

  let workCount = 0;
  let hasRecovery = false;
  let hasWarmOrCool = false;
  for (const step of executable) {
    const key = step.intensity?.trim().toLowerCase() ?? "";
    if (key === "active" || key === "interval") workCount += 1;
    if (key === "recovery" || key === "rest") hasRecovery = true;
    if (key === "warmup" || key === "cooldown") hasWarmOrCool = true;
  }

  // Long-run pace changes, work+recovery, or warmup/cooldown around work
  if (workCount >= 2) return true;
  if (hasRecovery && workCount >= 1) return true;
  if (hasWarmOrCool && workCount >= 1) return true;
  return false;
}

/**
 * Build the human structure clause, or null when the activity should use
 * the basic distance / pace / HR / load line instead.
 */
function buildStructureSummary(
  steps: WorkoutStep[],
  laps: Array<
    Pick<
      ActivityLap,
      | "distanceM"
      | "durationS"
      | "averagePaceSPerKm"
      | "intensity"
      | "wktStepIndex"
    >
  >,
): string | null {
  if (!looksStructured(steps)) return null;

  const segments = segmentExecutedSteps(laps);
  const segmentsByStep = groupSegmentsByStep(segments);
  const repeatChildren = findRepeatChildIndexes(steps);
  const parts: string[] = [];

  for (const step of steps) {
    if (repeatChildren.has(step.stepIndex)) continue;

    if (isRepeatStep(step)) {
      const children = collectRepeatChildren(steps, step.stepIndex);
      const repeatPart = formatRepeatPart(children, segmentsByStep);
      if (repeatPart) parts.push(repeatPart);
      continue;
    }

    const intensity = step.intensity?.trim().toLowerCase() ?? "";
    const stepSegments = segmentsByStep.get(step.stepIndex) ?? [];

    if (intensity === "warmup") {
      const distance = sumSegmentDistance(stepSegments);
      parts.push(
        distance > 0
          ? `${formatCompactKm(distance)} warmup`
          : formatPrescribedDuration(step, "warmup"),
      );
      continue;
    }

    if (intensity === "cooldown") {
      const distance = sumSegmentDistance(stepSegments);
      parts.push(
        distance > 0
          ? `${formatCompactKm(distance)} cooldown`
          : formatPrescribedDuration(step, "cooldown"),
      );
      continue;
    }

    // Standalone active / interval blocks (no enclosing repeat)
    if (intensity === "active" || intensity === "interval") {
      for (const segment of stepSegments) {
        const pace =
          segment.paceSPerKm != null
            ? ` @${formatCompactPace(segment.paceSPerKm)}`
            : "";
        if (segment.distanceM > 0) {
          parts.push(`${formatCompactKm(segment.distanceM)}${pace}`);
        }
      }
    }
  }

  return parts.length > 0 ? parts.join(", ") : null;
}

/** Identify step indexes consumed as children of a REPEAT control step */
function findRepeatChildIndexes(steps: WorkoutStep[]): Set<number> {
  const childIndexes = new Set<number>();
  for (const step of steps) {
    if (!isRepeatStep(step)) continue;
    for (const child of collectRepeatChildren(steps, step.stepIndex)) {
      childIndexes.add(child.stepIndex);
    }
  }
  return childIndexes;
}

/**
 * Children of a REPEAT are the preceding executable steps until a
 * warmup / cooldown / earlier repeat boundary.
 */
function collectRepeatChildren(
  steps: WorkoutStep[],
  repeatStepIndex: number,
): WorkoutStep[] {
  const repeatPos = steps.findIndex((step) => step.stepIndex === repeatStepIndex);
  if (repeatPos <= 0) return [];

  const children: WorkoutStep[] = [];
  for (let i = repeatPos - 1; i >= 0; i -= 1) {
    const step = steps[i];
    if (isRepeatStep(step)) break;
    const intensity = step.intensity?.trim().toLowerCase() ?? "";
    if (intensity === "warmup" || intensity === "cooldown") break;
    children.unshift(step);
  }
  return children;
}

/** Format `5*8min @4'06, 4'07 with 3min jogging` from a repeat group */
function formatRepeatPart(
  children: WorkoutStep[],
  segmentsByStep: Map<number, ExecutedSegment[]>,
): string | null {
  if (children.length === 0) return null;

  const work =
    children.find((step) => isIntervalWorkIntensity(step.intensity)) ??
    children[0];
  const recovery = children.find((step) => {
    const key = step.intensity?.trim().toLowerCase() ?? "";
    return key === "recovery" || key === "rest";
  });

  const workSegments = segmentsByStep.get(work.stepIndex) ?? [];
  const reps = workSegments.length > 0 ? workSegments.length : 1;
  const workDuration = formatStepDuration(work);
  const paces = workSegments
    .map((segment) =>
      segment.paceSPerKm != null ? formatCompactPace(segment.paceSPerKm) : null,
    )
    .filter((value): value is string => Boolean(value));

  let text = workDuration
    ? `${reps}*${workDuration}`
    : `${reps}*${work.intensity?.toLowerCase() ?? "rep"}`;
  if (paces.length > 0) {
    text += ` @${paces.join(", ")}`;
  }

  if (recovery) {
    const recoveryDuration = formatStepDuration(recovery);
    const recoveryStyle =
      recovery.intensity?.trim().toLowerCase() === "rest" ? "rest" : "jogging";
    if (recoveryDuration) {
      text += ` with ${recoveryDuration} ${recoveryStyle}`;
    } else {
      text += ` with ${recoveryStyle}`;
    }
  }

  return text;
}

/** Preferred duration label for a prescribed step (time or distance) */
function formatStepDuration(step: WorkoutStep): string | null {
  if (
    step.durationType === WORKOUT_DURATION_TYPES.TIME &&
    step.durationValue != null &&
    step.durationValue > 0
  ) {
    return formatCompactDuration(step.durationValue);
  }
  if (
    step.durationType === WORKOUT_DURATION_TYPES.DISTANCE &&
    step.durationValue != null &&
    step.durationValue > 0
  ) {
    return formatCompactKm(step.durationValue);
  }
  return null;
}

/** Fallback label when a warmup/cooldown has no executed distance */
function formatPrescribedDuration(step: WorkoutStep, label: string): string {
  const duration = formatStepDuration(step);
  return duration ? `${duration} ${label}` : label;
}

/** Group consecutive FIT laps that share the same workout step + intensity */
function segmentExecutedSteps(
  laps: Array<
    Pick<
      ActivityLap,
      | "distanceM"
      | "durationS"
      | "averagePaceSPerKm"
      | "intensity"
      | "wktStepIndex"
    >
  >,
): ExecutedSegment[] {
  const segments: ExecutedSegment[] = [];
  let current: ExecutedSegment | null = null;
  let currentKey: string | null = null;

  for (const lap of laps) {
    if (lap.wktStepIndex == null) {
      if (current) {
        current.paceSPerKm = finishSegmentPace(current);
        segments.push(current);
      }
      current = null;
      currentKey = null;
      continue;
    }

    const intensity = (lap.intensity ?? "").trim().toLowerCase();
    const key = `${lap.wktStepIndex}|${intensity}`;
    if (!current || currentKey !== key) {
      if (current) {
        current.paceSPerKm = finishSegmentPace(current);
        segments.push(current);
      }
      current = {
        stepIndex: lap.wktStepIndex,
        intensity,
        distanceM: 0,
        durationS: 0,
        paceWeightedSum: 0,
        paceDistanceSum: 0,
        paceSPerKm: null,
      };
      currentKey = key;
    }

    // Fold this lap into the open segment
    const distance = lap.distanceM ?? 0;
    const duration = lap.durationS ?? 0;
    current.distanceM += distance;
    current.durationS += duration;
    const pace = lapPaceSPerKm(lap);
    if (pace != null && pace > 0 && distance > 0) {
      current.paceWeightedSum += pace * distance;
      current.paceDistanceSum += distance;
    }
  }

  if (current) {
    current.paceSPerKm = finishSegmentPace(current);
    segments.push(current);
  }

  return segments;
}

/** Close out distance-weighted pace for one executed segment */
function finishSegmentPace(segment: ExecutedSegment): number | null {
  if (segment.paceDistanceSum > 0) {
    return segment.paceWeightedSum / segment.paceDistanceSum;
  }
  if (segment.distanceM > 0 && segment.durationS > 0) {
    return segment.durationS / (segment.distanceM / 1000);
  }
  return null;
}

/** Index executed segments by prescribed step */
function groupSegmentsByStep(
  segments: ExecutedSegment[],
): Map<number, ExecutedSegment[]> {
  const map = new Map<number, ExecutedSegment[]>();
  for (const segment of segments) {
    const list = map.get(segment.stepIndex) ?? [];
    list.push(segment);
    map.set(segment.stepIndex, list);
  }
  return map;
}

/** Sum meters across executed segments */
function sumSegmentDistance(segments: ExecutedSegment[]): number {
  return segments.reduce((sum, segment) => sum + segment.distanceM, 0);
}

/** Prefer stored FIT pace; fall back to distance / duration */
function lapPaceSPerKm(
  lap: Pick<ActivityLap, "distanceM" | "durationS" | "averagePaceSPerKm">,
): number | null {
  if (lap.averagePaceSPerKm != null && lap.averagePaceSPerKm > 0) {
    return lap.averagePaceSPerKm;
  }
  if (lap.distanceM && lap.distanceM > 0 && lap.durationS != null) {
    return lap.durationS / (lap.distanceM / 1000);
  }
  return null;
}

/** Repeat control nodes are not executable prescriptions */
function isRepeatStep(step: WorkoutStep): boolean {
  return step.durationType === WORKOUT_DURATION_TYPES.REPEAT_UNTIL_STEPS_CMPLT;
}

/** Compact km for LLM lines: `5.07km` */
function formatCompactKm(meters: number | null | undefined): string {
  if (meters == null || !Number.isFinite(meters)) return "—";
  return `${(meters / 1000).toFixed(2)}km`;
}

/** Compact pace for LLM lines: `4'06` */
function formatCompactPace(secondsPerKm: number | null | undefined): string {
  if (
    secondsPerKm == null ||
    !Number.isFinite(secondsPerKm) ||
    secondsPerKm <= 0
  ) {
    return "—";
  }
  const total = Math.round(secondsPerKm);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}'${String(seconds).padStart(2, "0")}`;
}

/** Compact duration for structure clauses: `8min`, `10s` */
function formatCompactDuration(seconds: number): string {
  const total = Math.round(seconds);
  if (total < 60) return `${total}s`;
  if (total % 60 === 0) return `${total / 60}min`;
  const minutes = Math.floor(total / 60);
  const rem = total % 60;
  return `${minutes}min${String(rem).padStart(2, "0")}s`;
}

/** Narrow unknown JSON numbers */
function asFiniteNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}
