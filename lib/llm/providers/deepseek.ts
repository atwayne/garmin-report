import type { LlmProvider } from "@/lib/llm/providers/types";
import { LlmProviderConfigError } from "@/lib/llm/types";

/** DeepSeek OpenAI-compatible chat completions endpoint */
const DEEPSEEK_CHAT_URL = "https://api.deepseek.com/chat/completions";

/** Prefer the fast Flash model for coach / plan calls */
const DEEPSEEK_DEFAULT_MODEL = "deepseek-flash";

/** Env var holding the DeepSeek API key (server-side only) */
const DEEPSEEK_API_KEY_ENV = "DEEPSEEK_API_KEY";

/**
 * DeepSeek chat provider.
 * One of the pluggable LLM backends — selected via LLM_PROVIDER=deepseek.
 */
export const deepseekProvider: LlmProvider = {
  id: "deepseek",
  displayName: "DeepSeek",
  defaultModel: DEEPSEEK_DEFAULT_MODEL,

  async completeChat({ messages, jsonMode, reasoning }) {
    const apiKey = process.env[DEEPSEEK_API_KEY_ENV]?.trim();
    if (!apiKey) {
      throw new LlmProviderConfigError("deepseek", DEEPSEEK_API_KEY_ENV);
    }

    const response = await fetch(DEEPSEEK_CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_DEFAULT_MODEL,
        // Reasoning follows the Settings → LLM toggle (off by default for speed)
        thinking: { type: reasoning ? "enabled" : "disabled" },
        stream: false,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        messages,
      }),
    });

    const payload = (await response.json()) as {
      error?: { message?: string };
      model?: string;
      choices?: Array<{ message?: { content?: string | null } }>;
    };

    if (!response.ok) {
      throw new Error(
        payload.error?.message ??
          `${deepseekProvider.displayName} request failed (${response.status})`,
      );
    }

    const content = payload.choices?.[0]?.message?.content?.trim() ?? "";
    return {
      content,
      model: payload.model ?? DEEPSEEK_DEFAULT_MODEL,
    };
  },
};
