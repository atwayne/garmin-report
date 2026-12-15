import type { ActivityDetail } from "@/lib/activities";
import {
  buildCoachMemoryInstructions,
  formatActiveCoachMemoriesPrompt,
} from "@/lib/coachMemoryLlm";
import { joinPromptBlocks } from "@/lib/llm/prompts/shared";
import { buildWorkoutMetricsPrompt } from "@/lib/llm/prompts/workoutMetrics";
import type { LlmChatMessage } from "@/lib/llm/types";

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
  /** Recorded gel / water intake for this workout */
  fuelingText?: string | null;
};

/** System prompt for single-workout coach analysis */
export function buildCoachAnalyseSystemPrompt(): string {
  return [
    "You are an experienced running coach.",
    "Review the workout metrics and give concise, actionable feedback.",
    "Cover overall effort, pacing, heart-rate response, and plan adherence when relevant.",
    "When an athlete note is provided, treat it as first-hand context on feel, pain, or fatigue.",
    "When workout fueling is provided, consider gel timing, carbohydrate, caffeine, and water intake.",
    "When an associated training plan is provided, evaluate how the session matched that prescription.",
    "When recent workouts, sleep/HRV, or today's plan are provided, use them for context on freshness and intent.",
    "Highlight strengths, call out risks or recovery needs, and suggest 2–4 concrete next steps.",
    "Use clear short paragraphs or bullet points. Avoid fluff and medical diagnoses.",
    "Keep the coaching write-up as Markdown.",
    "After the Markdown analysis, append a JSON object with only newMemories and outdatedMemories.",
    // Single-activity analysis should not store the session unless it is a pattern
    buildCoachMemoryInstructions({ singleActivity: true }),
  ].join(" ");
}

/** Append optional health / recent-work / plan blocks under the metrics */
function buildExtraContextPrompt(
  context?: CoachAnalyseExtraContext | null,
): string {
  if (!context) return "";
  // Prefer the athlete-chosen association; calendar-day plan is the toggle fallback
  const associatedOrCalendarPlan = context.associatedPlanText?.trim()
    ? context.associatedPlanText
    : context.planText;
  return joinPromptBlocks([
    context.healthText,
    context.workoutsText,
    associatedOrCalendarPlan,
    // Always attach recorded fueling when the athlete logged gels or water
    context.fuelingText,
  ]);
}

/** User prompt for single-workout coach analysis */
export function buildCoachAnalyseUserPrompt(
  activity: ActivityDetail,
  context?: CoachAnalyseExtraContext | null,
): string {
  const metricsPrompt = buildWorkoutMetricsPrompt(
    activity,
    context?.athleteNote,
  );
  const extraPrompt = buildExtraContextPrompt(context);
  const memoriesPrompt = formatActiveCoachMemoriesPrompt();
  const body = joinPromptBlocks([metricsPrompt, extraPrompt, memoriesPrompt]);
  return `Please analyse this running workout and coach me on it:\n\n${body}`;
}

/** Full chat messages for the coach analyse flow (easy to review end-to-end) */
export function buildCoachAnalyseMessages(
  activity: ActivityDetail,
  context?: CoachAnalyseExtraContext | null,
): LlmChatMessage[] {
  return [
    { role: "system", content: buildCoachAnalyseSystemPrompt() },
    { role: "user", content: buildCoachAnalyseUserPrompt(activity, context) },
  ];
}
