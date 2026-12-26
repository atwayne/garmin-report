/**
 * LLM integration surface: providers, shared client, prompts, and domain calls.
 *
 * Review prompts in ./prompts (barrel re-exports every builder).
 * Switch vendors with LLM_PROVIDER (default: deepseek) — see ./providers.
 */

export {
  analyseActivityWithLlm,
  reviewPeriodWithLlm,
  sendCoachMessageWithLlm,
  type CoachAnalysisResult,
  type CoachAnalyseExtraContext,
  type CoachMessageResult,
  type CoachReviewResult,
} from "@/lib/llm/coach";

export {
  buildTrainingPlanWithLlm,
  parseStructuredTrainingPlan,
  type PlanBuildResult,
  type PlanPromptContext,
} from "@/lib/llm/plan";

export { completeLlmChat } from "@/lib/llm/client";
export { getActiveLlmProvider } from "@/lib/llm/providers";
export { runCoachAgentTurn } from "@/lib/llm/agent";
export {
  formatGoalLine,
  buildCoachAnalyseMessages,
  buildCoachMessageMessages,
  buildCoachReviewMessages,
  buildPlanMessages,
  buildWorkoutMetricsPrompt,
} from "@/lib/llm/prompts";
export {
  isLlmProviderConfigError,
  LLM_FALLBACK_MODEL_LABEL,
  LLM_PROVIDER_IDS,
  LlmProviderConfigError,
  type LlmProviderId,
} from "@/lib/llm/types";
