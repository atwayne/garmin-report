import {
  buildCoachMemoryInstructions,
  formatActiveCoachMemoriesPrompt,
} from "@/lib/coachMemoryLlm";
import type { LlmChatMessage } from "@/lib/llm/types";

/** System prompt for free-form Tell Coach messages */
export function buildCoachMessageSystemPrompt(): string {
  return [
    "You are an experienced running coach talking with the athlete.",
    "Respond with a single JSON object only. Do not wrap it in markdown fences.",
    'Required JSON shape: { "reply": string, "newMemories": array, "outdatedMemories": array }.',
    "reply is concise, actionable coaching feedback in Markdown or plain text.",
    "Avoid fluff and medical diagnoses.",
    buildCoachMemoryInstructions(),
  ].join(" ");
}

/** User prompt wrapping the athlete message plus optional plan context */
export function buildCoachMessageUserPrompt(
  message: string,
  extraContext?: string | null,
): string {
  const memoriesPrompt = formatActiveCoachMemoriesPrompt();
  const contextBlock = extraContext?.trim()
    ? `\n\n${extraContext.trim()}`
    : "";
  return [
    "Athlete message to the coach:",
    message.trim(),
    contextBlock,
    "",
    memoriesPrompt,
    "",
    "Return only the JSON object defined in the system instructions.",
  ].join("\n");
}

/** Full chat messages for the Tell Coach flow */
export function buildCoachMessageMessages(
  message: string,
  extraContext?: string | null,
): LlmChatMessage[] {
  return [
    { role: "system", content: buildCoachMessageSystemPrompt() },
    {
      role: "user",
      content: buildCoachMessageUserPrompt(message, extraContext),
    },
  ];
}
