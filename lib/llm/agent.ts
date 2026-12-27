import { completeLlmChat } from "@/lib/llm/client";
import type {
  LlmChatMessage,
  LlmLogSource,
  LlmToolDefinition,
} from "@/lib/llm/types";

/** Default cap on tool-execution rounds before the loop stops */
export const COACH_AGENT_MAX_TOOL_ROUNDS = 6;

/** Inputs for one reusable coach-agent turn */
export type RunCoachAgentTurnInput = {
  source: LlmLogSource;
  systemPrompt: string;
  /** Prior user/assistant turns, already trimmed to the model window */
  history: LlmChatMessage[];
  userMessage: string;
  tools: LlmToolDefinition[];
  executeTool: (name: string, rawArgs: string) => string;
  maxToolRounds?: number;
  emptyResponseMessage: string;
};

/** One visible step from the coach-agent loop */
export type CoachAgentLoopEvent =
  | {
      kind: "assistant";
      content: string;
      reasoningContent: string | null;
    }
  | {
      kind: "tool";
      name: string;
      arguments: string;
      result: string;
    };

/** Final assistant text after the tool loop finishes */
export type RunCoachAgentTurnResult = {
  content: string;
  model: string;
  reasoningContent: string | null;
  /** Ordered assistant text + tool calls from the whole loop */
  events: CoachAgentLoopEvent[];
};

/**
 * Run one tool-using coach turn: model → local tools → model, until a final
 * answer or the round cap. Later slices reuse this with a different packet.
 */
export async function runCoachAgentTurn(
  input: RunCoachAgentTurnInput,
): Promise<RunCoachAgentTurnResult> {
  const maxToolRounds = input.maxToolRounds ?? COACH_AGENT_MAX_TOOL_ROUNDS;
  const messages: LlmChatMessage[] = [
    { role: "system", content: input.systemPrompt },
    ...input.history,
    { role: "user", content: input.userMessage },
  ];

  let toolRounds = 0;
  let model = "";
  const events: CoachAgentLoopEvent[] = [];
  // Later rounds log only newly appended messages; history reassembles the full prompt
  let previousLogId: number | null = null;
  let previousMessageCount = 0;

  while (true) {
    const result = await completeLlmChat({
      source: input.source,
      messages,
      tools: input.tools,
      allowToolCalls: true,
      emptyResponseMessage: input.emptyResponseMessage,
      auditDelta:
        previousLogId != null
          ? { previousLogId, previousMessageCount }
          : undefined,
    });
    previousLogId = result.logId;
    previousMessageCount = messages.length;
    model = result.model;
    const assistantText = result.content.trim();

    if (result.toolCalls.length === 0) {
      if (!assistantText) {
        throw new Error(input.emptyResponseMessage);
      }
      events.push({
        kind: "assistant",
        content: assistantText,
        reasoningContent: result.reasoningContent,
      });
      return {
        content: assistantText,
        model,
        reasoningContent: result.reasoningContent,
        events,
      };
    }

    if (toolRounds >= maxToolRounds) {
      throw new Error(
        `Coach stopped after ${maxToolRounds} tool rounds without a final reply.`,
      );
    }
    toolRounds += 1;

    // Keep mid-loop coach text; some turns speak and call a tool together
    if (assistantText) {
      events.push({
        kind: "assistant",
        content: assistantText,
        reasoningContent: result.reasoningContent,
      });
    }

    // Replay the assistant tool-call turn, including thinking traces
    messages.push({
      role: "assistant",
      content: result.content,
      tool_calls: result.toolCalls,
      reasoning_content: result.reasoningContent,
    });

    for (const call of result.toolCalls) {
      const toolResult = input.executeTool(
        call.function.name,
        call.function.arguments,
      );
      events.push({
        kind: "tool",
        name: call.function.name,
        arguments: call.function.arguments,
        result: toolResult,
      });
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: toolResult,
      });
    }
  }
}
