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
import { appendLlmLog } from "@/lib/llmLogDb";

/** Incremental audit context for later rounds of one tool-using turn */
export type LlmChatAuditDelta = {
  /** Log id of the previous round in this same athlete turn */
  previousLogId: number;
  /** Message count already recorded by earlier rounds of this turn */
  previousMessageCount: number;
};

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
  /**
   * When set, persist only messages appended since the previous round.
   * History reconstructs the full prompt from the chain of body files.
   */
  auditDelta?: LlmChatAuditDelta;
};

/** Successful completion plus the audit row written for this round */
export type CompleteLlmChatResult = LlmChatCompletionResult & {
  /** llm_logs id for this exchange, used to chain later tool-loop rounds */
  logId: number;
};

/**
 * Format the audit request: full prompt on the first call, delta on later
 * tool-loop rounds so each growing conversation is not rewritten in full.
 */
function formatAuditRequest(options: CompleteLlmChatOptions): {
  request: string;
  incremental: boolean;
  requestPrevId: number | null;
} {
  const delta = options.auditDelta;
  if (
    delta &&
    delta.previousMessageCount >= 0 &&
    delta.previousMessageCount < options.messages.length
  ) {
    return {
      request: formatLlmRequestLog(
        options.messages.slice(delta.previousMessageCount),
        options.tools,
      ),
      incremental: true,
      requestPrevId: delta.previousLogId,
    };
  }
  return {
    request: formatLlmRequestLog(options.messages, options.tools),
    incremental: false,
    requestPrevId: null,
  };
}

/**
 * Call the active LLM provider and persist the exchange to llm history.
 * Shared by coach analysis, Tell Coach, plan build/refresh, and the agent loop.
 */
export async function completeLlmChat(
  options: CompleteLlmChatOptions,
): Promise<CompleteLlmChatResult> {
  const provider = getActiveLlmProvider();
  const auditRequest = formatAuditRequest(options);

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
      request: auditRequest.request,
      error: errorMessage,
      requestPrevId: auditRequest.requestPrevId,
      incremental: auditRequest.incremental,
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
      request: auditRequest.request,
      error: errorMessage,
      requestPrevId: auditRequest.requestPrevId,
      incremental: auditRequest.incremental,
    });
    throw new Error(errorMessage);
  }

  const logged = appendLlmLog({
    source: options.source,
    model: result.model || provider.defaultModel,
    request: auditRequest.request,
    response: formatLlmResponseLog({
      content: result.content.trim(),
      toolCalls: result.toolCalls,
    }),
    requestPrevId: auditRequest.requestPrevId,
    incremental: auditRequest.incremental,
  });

  return {
    content: result.content.trim(),
    model: result.model || provider.defaultModel,
    toolCalls: result.toolCalls,
    reasoningContent: result.reasoningContent,
    logId: logged.id,
  };
}
