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
import { appendLlmLog } from "@/lib/planDb";

/** DeepSeek chat completions endpoint (OpenAI-compatible) */
const DEEPSEEK_CHAT_URL = "https://api.deepseek.com/chat/completions";

/** Prefer the fast Flash model for coach write-ups */
const DEEPSEEK_MODEL = "deepseek-flash";

/** Shape returned to the UI after a successful coach call */
export type CoachAnalysisResult = {
  analysis: string;
  model: string;
};

/** Optional Garmin / plan context attached to a coach analysis request */
export type CoachAnalyseExtraContext = {
  workoutsText?: string | null;
  healthText?: string | null;
  /** Calendar-day plan toggle (activity date prescription) */
  planText?: string | null;
  /** Manually associated scheduled plan for this workout */
  associatedPlanText?: string | null;
  /** Athlete note saved on this workout (feelings, pain, observations) */
  athleteNote?: string | null;
};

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

/** Compact human-readable workout metrics for the coach prompt */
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

/** Append optional health / recent-work / plan blocks under the metrics */
function buildExtraContextPrompt(
  context?: CoachAnalyseExtraContext | null,
): string {
  if (!context) return "";
  const blocks: string[] = [];
  if (context.healthText?.trim()) {
    blocks.push(context.healthText.trim());
  }
  if (context.workoutsText?.trim()) {
    blocks.push(context.workoutsText.trim());
  }
  // Prefer the athlete-chosen association; calendar-day plan is the toggle fallback
  if (context.associatedPlanText?.trim()) {
    blocks.push(context.associatedPlanText.trim());
  } else if (context.planText?.trim()) {
    blocks.push(context.planText.trim());
  }
  return blocks.length > 0 ? `\n\n${blocks.join("\n\n")}` : "";
}

/**
 * Ask DeepSeek for a running-coach analysis of the given activity metrics.
 * Uses DEEPSEEK_API_KEY from the server environment (.env.local).
 */
export async function analyseActivityWithDeepseek(
  activity: ActivityDetail,
  context?: CoachAnalyseExtraContext | null,
): Promise<CoachAnalysisResult> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured");
  }

  const metricsPrompt = buildWorkoutMetricsPrompt(
    activity,
    context?.athleteNote,
  );
  const extraPrompt = buildExtraContextPrompt(context);
  const systemPrompt = [
    "You are an experienced running coach.",
    "Review the workout metrics and give concise, actionable feedback.",
    "Cover overall effort, pacing, heart-rate response, and plan adherence when relevant.",
    "When an athlete note is provided, treat it as first-hand context on feel, pain, or fatigue.",
    "When an associated training plan is provided, evaluate how the session matched that prescription.",
    "When recent workouts, sleep/HRV, or today's plan are provided, use them for context on freshness and intent.",
    "Highlight strengths, call out risks or recovery needs, and suggest 2–4 concrete next steps.",
    "Use clear short paragraphs or bullet points. Avoid fluff and medical diagnoses.",
  ].join(" ");
  const userPrompt = `Please analyse this running workout and coach me on it:\n\n${metricsPrompt}${extraPrompt}`;
  // Readable audit text for the LLM history page
  const requestLog = [
    `[system]\n${systemPrompt}`,
    "",
    `[user]\n${userPrompt}`,
  ].join("\n");

  const response = await fetch(DEEPSEEK_CHAT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      // Skip long reasoning for a snappier coach write-up
      thinking: { type: "disabled" },
      stream: false,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  const payload = (await response.json()) as {
    error?: { message?: string };
    model?: string;
    choices?: Array<{ message?: { content?: string | null } }>;
  };

  if (!response.ok) {
    const errorMessage =
      payload.error?.message ?? `DeepSeek request failed (${response.status})`;
    // Persist the failed exchange so history stays complete
    appendLlmLog({
      source: "coach",
      model: payload.model ?? DEEPSEEK_MODEL,
      request: requestLog,
      error: errorMessage,
    });
    throw new Error(errorMessage);
  }

  const analysis = payload.choices?.[0]?.message?.content?.trim();
  if (!analysis) {
    const errorMessage = "DeepSeek returned an empty coach response";
    appendLlmLog({
      source: "coach",
      model: payload.model ?? DEEPSEEK_MODEL,
      request: requestLog,
      error: errorMessage,
    });
    throw new Error(errorMessage);
  }

  appendLlmLog({
    source: "coach",
    model: payload.model ?? DEEPSEEK_MODEL,
    request: requestLog,
    response: analysis,
  });

  return {
    analysis,
    model: payload.model ?? DEEPSEEK_MODEL,
  };
}
