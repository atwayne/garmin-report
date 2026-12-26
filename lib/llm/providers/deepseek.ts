import type { LlmProvider } from "@/lib/llm/providers/types";
import type { LlmChatMessage, LlmToolCall } from "@/lib/llm/types";
import { LlmProviderConfigError } from "@/lib/llm/types";

/** DeepSeek OpenAI-compatible chat completions endpoint */
const DEEPSEEK_CHAT_URL = "https://api.deepseek.com/chat/completions";

/** Prefer the fast Flash model for coach / plan calls */
const DEEPSEEK_DEFAULT_MODEL = "deepseek-flash";

/** Env var holding the DeepSeek API key (server-side only) */
const DEEPSEEK_API_KEY_ENV = "DEEPSEEK_API_KEY";

/** Raw tool-call shape returned by the Chat Completions API */
type DeepSeekToolCall = {
  id?: string;
  type?: string;
  function?: {
    name?: string;
    arguments?: string;
  };
};

/** Serialize one chat message, including tool and reasoning fields */
function serializeMessage(message: LlmChatMessage): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    role: message.role,
    content: message.content,
  };
  if (message.tool_calls && message.tool_calls.length > 0) {
    payload.tool_calls = message.tool_calls;
  }
  if (message.tool_call_id) {
    payload.tool_call_id = message.tool_call_id;
  }
  // Thinking + tools requires the prior reasoning trace on later requests
  if (message.reasoning_content) {
    payload.reasoning_content = message.reasoning_content;
  }
  return payload;
}

/** Keep only well-formed function tool calls from the provider payload */
function parseToolCalls(raw: DeepSeekToolCall[] | undefined): LlmToolCall[] {
  if (!raw || raw.length === 0) return [];
  const calls: LlmToolCall[] = [];
  for (const call of raw) {
    const id = call.id?.trim() ?? "";
    const name = call.function?.name?.trim() ?? "";
    if (!id || !name) continue;
    calls.push({
      id,
      type: "function",
      function: {
        name,
        arguments: call.function?.arguments ?? "{}",
      },
    });
  }
  return calls;
}

/**
 * DeepSeek chat provider.
 * One of the pluggable LLM backends — selected via LLM_PROVIDER=deepseek.
 */
export const deepseekProvider: LlmProvider = {
  id: "deepseek",
  displayName: "DeepSeek",
  defaultModel: DEEPSEEK_DEFAULT_MODEL,

  async completeChat({ messages, jsonMode, reasoning, tools }) {
    const apiKey = process.env[DEEPSEEK_API_KEY_ENV]?.trim();
    if (!apiKey) {
      throw new LlmProviderConfigError("deepseek", DEEPSEEK_API_KEY_ENV);
    }

    const hasTools = Boolean(tools && tools.length > 0);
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
        // JSON object mode conflicts with in-flight tool calls
        ...(!hasTools && jsonMode
          ? { response_format: { type: "json_object" } }
          : {}),
        ...(hasTools
          ? {
              tools,
              // `required` / named choices are rejected while thinking is on
              tool_choice: "auto",
            }
          : {}),
        messages: messages.map(serializeMessage),
      }),
    });

    const payload = (await response.json()) as {
      error?: { message?: string };
      model?: string;
      choices?: Array<{
        message?: {
          content?: string | null;
          reasoning_content?: string | null;
          tool_calls?: DeepSeekToolCall[];
        };
      }>;
    };

    if (!response.ok) {
      throw new Error(
        payload.error?.message ??
          `${deepseekProvider.displayName} request failed (${response.status})`,
      );
    }

    const choice = payload.choices?.[0]?.message;
    const content = choice?.content?.trim() ?? "";
    const reasoningContent = choice?.reasoning_content?.trim() || null;
    return {
      content,
      model: payload.model ?? DEEPSEEK_DEFAULT_MODEL,
      toolCalls: parseToolCalls(choice?.tool_calls),
      reasoningContent,
    };
  },
};
