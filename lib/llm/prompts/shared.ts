import type { LlmChatMessage, LlmToolDefinition } from "@/lib/llm/types";

/**
 * Join non-empty trimmed text blocks with blank lines.
 * Shared by coach / plan user prompts that assemble optional context.
 */
export function joinPromptBlocks(blocks: Array<string | null | undefined>): string {
  return blocks
    .map((block) => block?.trim() ?? "")
    .filter((block) => block.length > 0)
    .join("\n\n");
}

/**
 * Join prompt lines with newlines, dropping trailing empty entries only when
 * the caller wants a compact multi-line section.
 */
export function joinPromptLines(lines: string[]): string {
  return lines.join("\n");
}

/** Render one chat message for the LLM history audit log */
function formatLoggedMessage(message: LlmChatMessage): string {
  const header = `[${message.role}]`;
  const extras: string[] = [];
  if (message.tool_call_id) {
    extras.push(`tool_call_id=${message.tool_call_id}`);
  }
  if (message.tool_calls && message.tool_calls.length > 0) {
    extras.push(
      `tool_calls=${JSON.stringify(
        message.tool_calls.map((call) => ({
          id: call.id,
          name: call.function.name,
          arguments: call.function.arguments,
        })),
      )}`,
    );
  }
  const body = [extras.join("\n"), message.content].filter(Boolean).join("\n");
  return `${header}\n${body}`;
}

/**
 * Readable audit text for the LLM history page.
 * Uses the same [system] / [user] layout for every flow, plus tool traces.
 */
export function formatLlmRequestLog(
  messages: LlmChatMessage[],
  tools?: LlmToolDefinition[],
): string {
  const blocks = messages.map(formatLoggedMessage);
  if (tools && tools.length > 0) {
    blocks.push(
      `[tools]\n${tools.map((tool) => tool.function.name).join(", ")}`,
    );
  }
  return blocks.join("\n\n");
}

/** Readable audit text for a model turn, including any tool calls */
export function formatLlmResponseLog(input: {
  content: string;
  toolCalls?: Array<{
    id: string;
    function: { name: string; arguments: string };
  }>;
}): string {
  const toolCalls = input.toolCalls ?? [];
  if (toolCalls.length === 0) return input.content;
  return JSON.stringify(
    {
      content: input.content || null,
      tool_calls: toolCalls.map((call) => ({
        id: call.id,
        name: call.function.name,
        arguments: call.function.arguments,
      })),
    },
    null,
    2,
  );
}
