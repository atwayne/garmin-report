/** Supported LLM provider ids (extend when adding a new vendor) */
export const LLM_PROVIDER_IDS = ["deepseek"] as const;

/** One configured chat backend */
export type LlmProviderId = (typeof LLM_PROVIDER_IDS)[number];

/** Chat roles used by OpenAI-compatible providers, including tool results */
export type LlmChatRole = "system" | "user" | "assistant" | "tool";

/** One function call requested by the model */
export type LlmToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

/** JSON-schema tool the model may call */
export type LlmToolDefinition = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

/** Single message in an LLM chat completion request */
export type LlmChatMessage = {
  role: LlmChatRole;
  /** Visible text; may be empty on assistant tool-call turns */
  content: string;
  /** Present when the assistant asked to call tools */
  tool_calls?: LlmToolCall[];
  /** Present on tool-result messages; matches the originating call id */
  tool_call_id?: string;
  /**
   * DeepSeek thinking trace. Must be passed back on later tool-enabled
   * requests or the API returns 400.
   */
  reasoning_content?: string | null;
};

/** Options passed to a provider chat call */
export type LlmChatCompletionOptions = {
  messages: LlmChatMessage[];
  /** When true, ask the provider for a JSON object response */
  jsonMode?: boolean;
  /** When true, let the model reason before answering (slower, deeper) */
  reasoning?: boolean;
  /** Function tools available for this completion (agent loop) */
  tools?: LlmToolDefinition[];
};

/** Successful chat completion payload */
export type LlmChatCompletionResult = {
  content: string;
  model: string;
  /** Tool calls requested by the model; empty when the turn is a final answer */
  toolCalls: LlmToolCall[];
  /** Thinking trace to replay on the next tool-enabled request */
  reasoningContent: string | null;
};

/** LLM history / audit log source tags */
export type LlmLogSource = "coach" | "plan";

/** Fallback model label when a response omits the model field */
export const LLM_FALLBACK_MODEL_LABEL = "llm";

/**
 * Thrown when the active provider is missing its API key / config.
 * API routes map this to HTTP 503.
 */
export class LlmProviderConfigError extends Error {
  readonly code = "LLM_PROVIDER_CONFIG" as const;
  readonly providerId: LlmProviderId;
  readonly envVar: string;

  constructor(providerId: LlmProviderId, envVar: string) {
    super(
      `LLM provider "${providerId}" is not configured (missing ${envVar})`,
    );
    this.name = "LlmProviderConfigError";
    this.providerId = providerId;
    this.envVar = envVar;
  }
}

/** True when an error means the active LLM provider is misconfigured */
export function isLlmProviderConfigError(error: unknown): boolean {
  return error instanceof LlmProviderConfigError;
}
