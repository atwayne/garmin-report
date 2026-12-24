import { getAppSettings } from "@/lib/appSettingsDb";
import { getActiveLlmProvider } from "@/lib/llm/providers";
import { formatLlmRequestLog } from "@/lib/llm/prompts/shared";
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
};

/**
 * Call the active LLM provider and persist the exchange to llm history.
 * Shared by coach analysis, Tell Coach, and plan build/refresh.
 */
export async function completeLlmChat(
  options: CompleteLlmChatOptions,
): Promise<LlmChatCompletionResult> {
  const provider = getActiveLlmProvider();
  const requestLog = formatLlmRequestLog(options.messages);

  let result: LlmChatCompletionResult;
  try {
    result = await provider.completeChat({
      messages: options.messages,
      jsonMode: options.jsonMode,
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

  if (!result.content.trim()) {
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
    response: result.content,
  });

  return {
    content: result.content.trim(),
    model: result.model || provider.defaultModel,
  };
}
