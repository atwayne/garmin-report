import type { LlmChatMessage } from "@/lib/llm/types";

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

/**
 * Readable audit text for the LLM history page.
 * Uses the same [system] / [user] layout for every flow.
 */
export function formatLlmRequestLog(messages: LlmChatMessage[]): string {
  return messages
    .map((message) => `[${message.role}]\n${message.content}`)
    .join("\n\n");
}
