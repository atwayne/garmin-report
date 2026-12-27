import { serializeCoachToolStep } from "@/lib/coachChatFormat";
import {
  COACH_CHAT_SESSION_DEFAULT_TITLE,
  coachChatSessionTitleFromMessage,
  type CoachChatMessage,
  type CoachChatRole,
  type CoachChatSession,
} from "@/lib/coachChatTypes";
import type { CoachAgentLoopEvent } from "@/lib/llm/agent";
import { getPlanDb } from "@/lib/planDb";

/** Newest mixed turns kept for the Ask Coach UI (user, tool, assistant) */
export const COACH_CHAT_UI_LIMIT = 200;

/** Newest user/assistant turns replayed to the model on the next message */
export const COACH_CHAT_MODEL_LIMIT = 40;

/** Row shape for the coach_messages table */
type CoachChatRow = {
  id: number;
  role: CoachChatRole;
  content: string;
  reasoning_content: string | null;
  model: string | null;
  tool_name: string | null;
  created_at: string;
};

/** Row shape for the coach_chat_sessions table, plus a turn count */
type CoachChatSessionRow = {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
};

/** Map a DB row into the shared chat-message type */
function mapCoachChatRow(row: CoachChatRow): CoachChatMessage {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    reasoningContent: row.reasoning_content,
    model: row.model,
    toolName: row.tool_name,
    createdAt: row.created_at,
  };
}

/** Map a session row into the shared session type */
function mapCoachChatSessionRow(row: CoachChatSessionRow): CoachChatSession {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messageCount: row.message_count,
  };
}

/** SQL fragment that counts turns stored on a session */
const SESSION_MESSAGE_COUNT_SQL = `(
  SELECT COUNT(*) FROM coach_messages m WHERE m.session_id = s.id
)`;

/**
 * Load Ask Coach sessions newest-updated first so a continued chat stays on top.
 */
export function listCoachChatSessions(): CoachChatSession[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT s.id, s.title, s.created_at, s.updated_at,
              ${SESSION_MESSAGE_COUNT_SQL} AS message_count
       FROM coach_chat_sessions s
       ORDER BY s.updated_at DESC, s.id DESC`,
    )
    .all() as CoachChatSessionRow[];
  return rows.map(mapCoachChatSessionRow);
}

/** Load one Ask Coach session, or null when the id is unknown */
export function getCoachChatSession(id: number): CoachChatSession | null {
  const db = getPlanDb();
  const row = db
    .prepare(
      `SELECT s.id, s.title, s.created_at, s.updated_at,
              ${SESSION_MESSAGE_COUNT_SQL} AS message_count
       FROM coach_chat_sessions s
       WHERE s.id = ?`,
    )
    .get(id) as CoachChatSessionRow | undefined;
  return row ? mapCoachChatSessionRow(row) : null;
}

/** Insert an empty Ask Coach session and return the stored row */
export function createCoachChatSession(
  title = COACH_CHAT_SESSION_DEFAULT_TITLE,
): CoachChatSession {
  const db = getPlanDb();
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO coach_chat_sessions (title, created_at, updated_at)
       VALUES (@title, @createdAt, @updatedAt)`,
    )
    .run({
      title: title.trim() || COACH_CHAT_SESSION_DEFAULT_TITLE,
      createdAt: now,
      updatedAt: now,
    });
  const created = getCoachChatSession(Number(result.lastInsertRowid));
  if (!created) {
    throw new Error("Failed to create coach chat session");
  }
  return created;
}

/**
 * Ensure at least one session exists so Ask Coach always has a thread to open.
 * Empty DBs get a blank session on first load.
 */
export function ensureCoachChatSessions(): CoachChatSession[] {
  const existing = listCoachChatSessions();
  if (existing.length > 0) return existing;
  createCoachChatSession();
  return listCoachChatSessions();
}

/**
 * Start a new Ask Coach session.
 * Reuses the newest empty session so repeated New session clicks stay tidy.
 */
export function startCoachChatSession(): CoachChatSession {
  const empty = listCoachChatSessions().find(
    (session) => session.messageCount === 0,
  );
  if (empty) return empty;
  return createCoachChatSession();
}

/**
 * Load the newest Ask Coach turns in chronological order, including loop steps.
 * Older history stays in SQLite but is omitted from the UI window.
 * coach_messages is the source of truth; LLM audit files are not consulted.
 */
export function listCoachChatMessages(
  sessionId: number,
  limit = COACH_CHAT_UI_LIMIT,
): CoachChatMessage[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT id, role, content, reasoning_content, model, tool_name, created_at
       FROM coach_messages
       WHERE session_id = @sessionId
       ORDER BY id DESC
       LIMIT @limit`,
    )
    .all({ sessionId, limit }) as CoachChatRow[];
  return rows.map(mapCoachChatRow).reverse();
}

/**
 * Load recent user/assistant turns for the next model call in one session.
 * Tool steps stay in the UI thread; coach text from the loop is kept.
 */
export function listCoachChatHistoryForModel(
  sessionId: number,
  limit = COACH_CHAT_MODEL_LIMIT,
): CoachChatMessage[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT id, role, content, reasoning_content, model, tool_name, created_at
       FROM coach_messages
       WHERE session_id = @sessionId
         AND role IN ('user', 'assistant')
       ORDER BY id DESC
       LIMIT @limit`,
    )
    .all({ sessionId, limit }) as CoachChatRow[];
  return rows.map(mapCoachChatRow).reverse();
}

/** Append one chat row and return the stored message */
export function appendCoachChatMessage(input: {
  sessionId: number;
  role: CoachChatRole;
  content: string;
  reasoningContent?: string | null;
  model?: string | null;
  toolName?: string | null;
  createdAt?: string;
}): CoachChatMessage {
  const db = getPlanDb();
  const createdAt = input.createdAt ?? new Date().toISOString();
  const content = input.content.trim();
  const result = db
    .prepare(
      `INSERT INTO coach_messages (
         role, content, reasoning_content, model, tool_name, session_id, created_at
       )
       VALUES (
         @role, @content, @reasoningContent, @model, @toolName, @sessionId, @createdAt
       )`,
    )
    .run({
      role: input.role,
      content,
      reasoningContent: input.reasoningContent?.trim() || null,
      model: input.model?.trim() || null,
      toolName: input.toolName?.trim() || null,
      sessionId: input.sessionId,
      createdAt,
    });

  return {
    id: Number(result.lastInsertRowid),
    role: input.role,
    content,
    reasoningContent: input.reasoningContent?.trim() || null,
    model: input.model?.trim() || null,
    toolName: input.toolName?.trim() || null,
    createdAt,
  };
}

/**
 * Persist one completed Ask Coach turn: athlete message plus every loop event.
 * Runs in a transaction so a failed write cannot leave a half-thread.
 */
export function appendCoachChatTurn(input: {
  sessionId: number;
  userMessage: string;
  events: CoachAgentLoopEvent[];
  model: string;
}): void {
  const db = getPlanDb();
  const writeTurn = db.transaction(() => {
    writeCoachChatTurn(input);
    touchCoachChatSession(input.sessionId, input.userMessage);
  });
  writeTurn();
}

/**
 * Bump a session's updated_at and name it from the first athlete message.
 * Later turns keep the original title so the sidebar stays stable.
 */
function touchCoachChatSession(sessionId: number, userMessage: string): void {
  const db = getPlanDb();
  const session = getCoachChatSession(sessionId);
  if (!session) return;

  const now = new Date().toISOString();
  // Name the session from the first athlete question only
  const userTurns = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM coach_messages
         WHERE session_id = ? AND role = 'user'`,
      )
      .get(sessionId) as { c: number }
  ).c;
  const shouldRename =
    userTurns === 1 && session.title === COACH_CHAT_SESSION_DEFAULT_TITLE;
  db.prepare(
    `UPDATE coach_chat_sessions
     SET title = @title, updated_at = @updatedAt
     WHERE id = @sessionId`,
  ).run({
    sessionId,
    title: shouldRename
      ? coachChatSessionTitleFromMessage(userMessage)
      : session.title,
    updatedAt: now,
  });
}

/** Insert the athlete message and ordered loop events */
function writeCoachChatTurn(input: {
  sessionId: number;
  userMessage: string;
  events: CoachAgentLoopEvent[];
  model: string | null;
  createdAt?: string;
}): void {
  appendCoachChatMessage({
    sessionId: input.sessionId,
    role: "user",
    content: input.userMessage,
    createdAt: input.createdAt,
  });
  for (const event of input.events) {
    if (event.kind === "assistant") {
      appendCoachChatMessage({
        sessionId: input.sessionId,
        role: "assistant",
        content: event.content,
        reasoningContent: event.reasoningContent,
        model: input.model,
        createdAt: input.createdAt,
      });
      continue;
    }
    appendCoachChatMessage({
      sessionId: input.sessionId,
      role: "tool",
      toolName: event.name,
      content: serializeCoachToolStep({
        arguments: event.arguments,
        result: event.result,
      }),
      createdAt: input.createdAt,
    });
  }
}
