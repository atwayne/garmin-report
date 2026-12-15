import type { CoachPeriodReviewContext } from "@/lib/coachReviewContext";
import {
  buildCoachMemoryInstructions,
  formatActiveCoachMemoriesPrompt,
} from "@/lib/coachMemoryLlm";
import { joinPromptBlocks } from "@/lib/llm/prompts/shared";
import type { LlmChatMessage } from "@/lib/llm/types";

/**
 * System prompt for on-demand weekly / monthly coaching reviews.
 * Uses Markdown body + trailing memory JSON (same shape as single-workout analyse)
 * so long write-ups with quotes do not have to be JSON-escaped.
 */
export function buildCoachReviewSystemPrompt(): string {
  return [
    "You are an experienced running coach writing an on-demand period review.",
    "Write a concise, actionable Markdown review for the requested week or month.",
    "Cover volume and intensity trends, recovery (sleep/HRV when present), plan adherence / phase when present, and 2–4 concrete next steps.",
    "Use only the training data provided. If a slice is missing or empty, say so — never invent workouts, paces, or health readings.",
    "Avoid fluff and medical diagnoses.",
    "Keep the coaching write-up as Markdown.",
    "After the Markdown review, append a JSON object with only newMemories and outdatedMemories.",
    buildCoachMemoryInstructions(),
  ].join(" ");
}

/** User prompt assembling period context for the review */
export function buildCoachReviewUserPrompt(
  context: CoachPeriodReviewContext,
): string {
  const { period } = context;
  const openNote =
    period.to < period.periodEnd
      ? `Note: this period runs through ${period.periodEnd}; only review completed days through ${period.to}.`
      : null;

  const body = joinPromptBlocks([
    `Period review request: ${period.label} (${period.kind}, ${period.from} → ${period.to}).`,
    openNote,
    context.goalText,
    context.totalsText,
    context.workoutsText,
    context.healthText,
    context.planText,
    formatActiveCoachMemoriesPrompt(),
  ]);

  return `Please write a coaching review for this training period:\n\n${body}`;
}

/** Full chat messages for the period-review flow */
export function buildCoachReviewMessages(
  context: CoachPeriodReviewContext,
): LlmChatMessage[] {
  return [
    { role: "system", content: buildCoachReviewSystemPrompt() },
    { role: "user", content: buildCoachReviewUserPrompt(context) },
  ];
}
