import type {
  LlmChatCompletionOptions,
  LlmChatCompletionResult,
  LlmProviderId,
} from "@/lib/llm/types";

/** Contract every LLM vendor adapter must implement */
export type LlmProvider = {
  /** Stable id used by LLM_PROVIDER env */
  id: LlmProviderId;
  /** Human-readable vendor name for logs / UI copy */
  displayName: string;
  /** Default model id when the API omits one */
  defaultModel: string;
  /** Perform one chat completion against this vendor */
  completeChat(
    options: LlmChatCompletionOptions,
  ): Promise<LlmChatCompletionResult>;
};
