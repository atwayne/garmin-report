/** Roles stored in the Ask Coach thread, including agent tool rounds */
export const COACH_CHAT_ROLES = ["user", "assistant", "tool"] as const;

/** One role in a stored Ask Coach turn */
export type CoachChatRole = (typeof COACH_CHAT_ROLES)[number];

/** One persisted Ask Coach turn shown in the conversation thread */
export type CoachChatMessage = {
  id: number;
  role: CoachChatRole;
  content: string;
  /** DeepSeek thinking trace; replayed on later tool-enabled requests */
  reasoningContent: string | null;
  model: string | null;
  /** Function name when this row is a tool-loop step */
  toolName: string | null;
  createdAt: string;
};

/** Whether a stored row should be replayed to the model as chat history */
export function isCoachChatHistoryRole(
  role: CoachChatRole,
): role is "user" | "assistant" {
  return role === "user" || role === "assistant";
}
