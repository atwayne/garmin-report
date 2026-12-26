import type { ActivityDetail } from "@/lib/activities";
import {
  isCoachChatHistoryRole,
  type CoachChatMessage,
} from "@/lib/coachChatTypes";
import type { CoachAgentLoopEvent } from "@/lib/llm/agent";
import type { CoachPeriodReviewContext } from "@/lib/coachReviewContext";
import { persistCoachMemoryUpdatesFromResponse } from "@/lib/coachMemoryLlm";
import { runCoachAgentTurn } from "@/lib/llm/agent";
import { completeLlmChat } from "@/lib/llm/client";
import {
  COACH_AGENT_TOOLS,
  executeCoachAgentTool,
} from "@/lib/llm/coachTools";
import {
  buildCoachAnalyseMessages,
  buildCoachReviewMessages,
  type CoachAnalyseExtraContext,
} from "@/lib/llm/prompts";
import { buildCoachAgentSystemPrompt } from "@/lib/llm/prompts/coachAgent";
import type { LlmChatMessage } from "@/lib/llm/types";

/** Shape returned to the UI after a successful coach analysis call */
export type CoachAnalysisResult = {
  analysis: string;
  model: string;
};

/** Shape returned after a Tell Coach message */
export type CoachMessageResult = {
  reply: string;
  model: string;
  /** Thinking trace to persist with the assistant turn */
  reasoningContent: string | null;
  /** Full loop: mid-turn coach text plus tool calls, in order */
  events: CoachAgentLoopEvent[];
};

/** Convert stored user/assistant turns into provider messages for the next agent call */
function historyToLlmMessages(history: CoachChatMessage[]): LlmChatMessage[] {
  return history
    .filter((turn) => isCoachChatHistoryRole(turn.role))
    .map((turn) => ({
      role: turn.role,
      content: turn.content,
      reasoning_content: turn.reasoningContent,
    }));
}

/** Shape returned after an on-demand period review */
export type CoachReviewResult = {
  review: string;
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
 * Send a free-form athlete message through the tool-using coach agent.
 * Returns Markdown for the UI. Memory writes happen via update_memories,
 * with the old JSON-delta protocol kept as a fallback.
 */
export async function sendCoachMessageWithLlm(
  message: string,
  history: CoachChatMessage[] = [],
): Promise<CoachMessageResult> {
  const result = await runCoachAgentTurn({
    source: "coach",
    systemPrompt: buildCoachAgentSystemPrompt(),
    history: historyToLlmMessages(history),
    userMessage: message,
    tools: COACH_AGENT_TOOLS,
    executeTool: executeCoachAgentTool,
    emptyResponseMessage: "LLM returned an empty coach response",
  });

  // Fallback: persist memory JSON if the model appended it instead of calling the tool
  const parsedMemories = persistCoachMemoryUpdatesFromResponse(result.content);
  const replyFromJson =
    parsedMemories.json && typeof parsedMemories.json.reply === "string"
      ? parsedMemories.json.reply.trim()
      : "";
  const reply = replyFromJson || parsedMemories.remainder || result.content;
  if (!reply.trim()) {
    throw new Error("LLM returned an empty coach response");
  }

  const cleanedReply = reply.trim();
  // Keep the stored loop aligned with the Markdown the athlete actually sees
  const events = result.events.map((event, index) => {
    const isLast = index === result.events.length - 1;
    if (isLast && event.kind === "assistant") {
      return { ...event, content: cleanedReply };
    }
    return event;
  });

  return {
    reply: cleanedReply,
    model: result.model,
    reasoningContent: result.reasoningContent,
    events,
  };
}

/**
 * Ask the active LLM for a weekly / monthly coaching review.
 * Persists memory deltas, then returns Markdown for the UI.
 * Protocol matches analyse: Markdown body + trailing memory JSON (not jsonMode),
 * with a loose fallback when the model still wraps the write-up in JSON.
 */
export async function reviewPeriodWithLlm(
  context: CoachPeriodReviewContext,
): Promise<CoachReviewResult> {
  const messages = buildCoachReviewMessages(context);
  const result = await completeLlmChat({
    source: "coach",
    messages,
    emptyResponseMessage: "LLM returned an empty coach review",
  });

  const parsedMemories = persistCoachMemoryUpdatesFromResponse(result.content);
  const reviewFromJson =
    parsedMemories.json && typeof parsedMemories.json.review === "string"
      ? parsedMemories.json.review.trim()
      : "";
  // Prefer a recovered/parsed review field; else the Markdown remainder
  const review = reviewFromJson || parsedMemories.remainder || result.content;
  if (!review.trim()) {
    throw new Error("LLM returned an empty coach review");
  }

  return {
    review: review.trim(),
    model: result.model,
  };
}

export type { CoachAnalyseExtraContext };
