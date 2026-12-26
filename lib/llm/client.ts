import { getAppSettings } from "@/lib/appSettingsDb";
import { getActiveLlmProvider } from "@/lib/llm/providers";
import {
  formatLlmRequestLog,
  formatLlmResponseLog,
} from "@/lib/llm/prompts/shared";
import type {
  LlmChatCompletionOptions,
  LlmChatCompletionResult,
  LlmLogSource,
} from "@/lib/llm/types";
import { appendLlmLog } from "@/lib/planDb";

/** Options for a logged chat completion against the active provider */
export type CompleteLlmChatOptions = LlmChatCompletionOptions & {
  /** Audit log source tag (coach vs plan) */
  source: LlmLogSource;
  /** Error text when the model returns an empty body */
  emptyResponseMessage: string;
  /**
   * When true, an empty content body is allowed if the model returned tool
   * calls. Used by the coach agent loop.
   */
  allowToolCalls?: boolean;
};

/**
 * Call the active LLM provider and persist the exchange to llm history.
 * Shared by coach analysis, Tell Coach, plan build/refresh, and the agent loop.
 */
export async function completeLlmChat(
  options: CompleteLlmChatOptions,
): Promise<LlmChatCompletionResult> {
  const provider = getActiveLlmProvider();
  const requestLog = formatLlmRequestLog(options.messages, options.tools);

  let result: LlmChatCompletionResult;
  try {
    result = await provider.completeChat({
      messages: options.messages,
      jsonMode: options.jsonMode,
      tools: options.tools,
      // Athlete preference from Settings → LLM (explicit option wins)
      reasoning: options.reasoning ?? getAppSettings().llmReasoningEnabled,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "LLM request failed";
    appendLlmLog({
      source: options.source,
      model: provider.defaultModel,
      request: requestLog,
      error: errorMessage,
    });
    throw error;
  }

  const hasToolCalls = result.toolCalls.length > 0;
  const allowEmpty = Boolean(options.allowToolCalls && hasToolCalls);
  if (!result.content.trim() && !allowEmpty) {
    const errorMessage = options.emptyResponseMessage;
    appendLlmLog({
      source: options.source,
      model: result.model || provider.defaultModel,
      request: requestLog,
      error: errorMessage,
    });
    throw new Error(errorMessage);
  }

  appendLlmLog({
    source: options.source,
    model: result.model || provider.defaultModel,
    request: requestLog,
    response: formatLlmResponseLog({
      content: result.content.trim(),
      toolCalls: result.toolCalls,
    }),
  });

  return {
    content: result.content.trim(),
    model: result.model || provider.defaultModel,
    toolCalls: result.toolCalls,
    reasoningContent: result.reasoningContent,
  };
}
