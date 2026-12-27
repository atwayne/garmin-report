/** Roles stored in the Ask Coach thread, including agent tool rounds */
export const COACH_CHAT_ROLES = ["user", "assistant", "tool"] as const;

/** One role in a stored Ask Coach turn */
export type CoachChatRole = (typeof COACH_CHAT_ROLES)[number];

/** Placeholder title until the first athlete message names the session */
export const COACH_CHAT_SESSION_DEFAULT_TITLE = "New session";

/** Max characters kept when a session title is taken from the first message */
export const COACH_CHAT_SESSION_TITLE_MAX = 48;

/** localStorage key for the last selected Ask Coach session */
export const COACH_CHAT_SESSION_STORAGE_KEY = "garmin-report.coach-chat-session";

/** localStorage key for whether the Ask Coach session list is expanded */
export const COACH_CHAT_SESSIONS_OPEN_STORAGE_KEY =
  "garmin-report.coach-sessions-expanded";

/** One persisted Ask Coach conversation the athlete can reopen */
export type CoachChatSession = {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** Stored turns in this session, including tool-loop steps */
  messageCount: number;
};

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

/** Parse a session id from a query string, JSON body, or path segment */
export function parseCoachChatSessionId(value: unknown): number | null {
  const id =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : NaN;
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

/** Build a session title from the first athlete message */
export function coachChatSessionTitleFromMessage(message: string): string {
  const collapsed = message.replace(/\s+/g, " ").trim();
  if (!collapsed) return COACH_CHAT_SESSION_DEFAULT_TITLE;
  if (collapsed.length <= COACH_CHAT_SESSION_TITLE_MAX) return collapsed;
  return `${collapsed.slice(0, COACH_CHAT_SESSION_TITLE_MAX - 1)}…`;
}
