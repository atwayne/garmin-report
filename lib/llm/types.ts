/** Supported LLM provider ids (extend when adding a new vendor) */
export const LLM_PROVIDER_IDS = ["deepseek"] as const;

/** One configured chat backend */
export type LlmProviderId = (typeof LLM_PROVIDER_IDS)[number];

/** Chat roles used by OpenAI-compatible providers */
export type LlmChatRole = "system" | "user" | "assistant";

/** Single message in an LLM chat completion request */
export type LlmChatMessage = {
  role: LlmChatRole;
  content: string;
};

/** Options passed to a provider chat call */
export type LlmChatCompletionOptions = {
  messages: LlmChatMessage[];
  /** When true, ask the provider for a JSON object response */
  jsonMode?: boolean;
  /** When true, let the model reason before answering (slower, deeper) */
  reasoning?: boolean;
};

/** Successful chat completion payload */
export type LlmChatCompletionResult = {
  content: string;
  model: string;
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
