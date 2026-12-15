import type { ActivityDetail } from "@/lib/activities";
import { persistCoachMemoryUpdatesFromResponse } from "@/lib/coachMemoryLlm";
import { completeLlmChat } from "@/lib/llm/client";
import {
  buildCoachAnalyseMessages,
  buildCoachMessageMessages,
  type CoachAnalyseExtraContext,
} from "@/lib/llm/prompts";

/** Shape returned to the UI after a successful coach analysis call */
export type CoachAnalysisResult = {
  analysis: string;
  model: string;
};

/** Shape returned after a Tell Coach message */
export type CoachMessageResult = {
  reply: string;
  model: string;
};

/**
 * Ask the active LLM provider for a running-coach analysis of the activity.
 * Persists memory deltas, then returns Markdown for the UI.
 */
export async function analyseActivityWithLlm(
  activity: ActivityDetail,
  context?: CoachAnalyseExtraContext | null,
): Promise<CoachAnalysisResult> {
  const messages = buildCoachAnalyseMessages(activity, context);
  const result = await completeLlmChat({
    source: "coach",
    messages,
    emptyResponseMessage: "LLM returned an empty coach response",
  });

  // Persist memory deltas, then keep the Markdown write-up as the UI protocol
  const parsedMemories = persistCoachMemoryUpdatesFromResponse(result.content);
  const analysisFromJson =
    parsedMemories.json && typeof parsedMemories.json.analysis === "string"
      ? parsedMemories.json.analysis.trim()
      : "";
  const analysis = analysisFromJson || parsedMemories.remainder || result.content;
  if (!analysis) {
    throw new Error("LLM returned an empty coach response");
  }

  return {
    analysis,
    model: result.model,
  };
}

/**
 * Send a free-form athlete message to the coach LLM.
 * Returns a Markdown/plain reply and persists any memory deltas.
 */
export async function sendCoachMessageWithLlm(
  message: string,
  extraContext?: string | null,
): Promise<CoachMessageResult> {
  const messages = buildCoachMessageMessages(message, extraContext);
  const result = await completeLlmChat({
    source: "coach",
    messages,
    jsonMode: true,
    emptyResponseMessage: "LLM returned an empty coach response",
  });

  const parsedMemories = persistCoachMemoryUpdatesFromResponse(result.content);
  const replyFromJson =
    parsedMemories.json && typeof parsedMemories.json.reply === "string"
      ? parsedMemories.json.reply.trim()
      : "";
  // Fall back to leftover text if the model omitted the reply field
  const reply = replyFromJson || parsedMemories.remainder;
  if (!reply) {
    throw new Error("LLM returned an empty coach response");
  }

  return {
    reply,
    model: result.model,
  };
}

export type { CoachAnalyseExtraContext };
