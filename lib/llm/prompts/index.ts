/**
 * LLM prompt builders — single place to review every system/user prompt.
 *
 * Flows:
 * - coachAnalyse  — single-workout analysis (Markdown + memory JSON)
 * - coachMessage  — free-form Tell Coach chat (JSON reply + memories)
 * - coachReview   — on-demand weekly / monthly review (Markdown + memory JSON)
 * - plan          — training plan build / 7-day refresh (structured JSON)
 *
 * Shared helpers live in ./shared; workout metric formatting in ./workoutMetrics.
 */

export {
  buildCoachAnalyseMessages,
  buildCoachAnalyseSystemPrompt,
  buildCoachAnalyseUserPrompt,
  type CoachAnalyseExtraContext,
} from "@/lib/llm/prompts/coachAnalyse";

export {
  buildCoachMessageMessages,
  buildCoachMessageSystemPrompt,
  buildCoachMessageUserPrompt,
} from "@/lib/llm/prompts/coachMessage";

export {
  buildCoachReviewMessages,
  buildCoachReviewSystemPrompt,
  buildCoachReviewUserPrompt,
} from "@/lib/llm/prompts/coachReview";

export {
  buildPlanMessages,
  buildPlanSystemPrompt,
  buildPlanUserPrompt,
  formatGoalLine,
  type PlanPromptContext,
  type PlanUserPromptInput,
} from "@/lib/llm/prompts/plan";

export {
  formatLlmRequestLog,
  joinPromptBlocks,
  joinPromptLines,
} from "@/lib/llm/prompts/shared";

export { buildWorkoutMetricsPrompt } from "@/lib/llm/prompts/workoutMetrics";
