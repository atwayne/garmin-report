import { serializeCoachToolStep } from "@/lib/coachChatFormat";
import { rebuildCoachChatTurnsFromLlmLogs } from "@/lib/coachChatRebuild";
import type { CoachChatMessage, CoachChatRole } from "@/lib/coachChatTypes";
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

/**
 * Load the newest Ask Coach turns in chronological order, including loop steps.
 * Older history stays in SQLite but is omitted from the UI window.
 */
export function listCoachChatMessages(
  limit = COACH_CHAT_UI_LIMIT,
): CoachChatMessage[] {
  restoreCoachChatLoopFromLogs();
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT id, role, content, reasoning_content, model, tool_name, created_at
       FROM coach_messages
       ORDER BY id DESC
       LIMIT @limit`,
    )
    .all({ limit }) as CoachChatRow[];
  return rows.map(mapCoachChatRow).reverse();
}

/**
 * Load recent user/assistant turns for the next model call.
 * Tool steps stay in the UI thread; coach text from the loop is kept.
 */
export function listCoachChatHistoryForModel(
  limit = COACH_CHAT_MODEL_LIMIT,
): CoachChatMessage[] {
  restoreCoachChatLoopFromLogs();
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT id, role, content, reasoning_content, model, tool_name, created_at
       FROM coach_messages
       WHERE role IN ('user', 'assistant')
       ORDER BY id DESC
       LIMIT @limit`,
    )
    .all({ limit }) as CoachChatRow[];
  return rows.map(mapCoachChatRow).reverse();
}

/** Append one chat row and return the stored message */
export function appendCoachChatMessage(input: {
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
         role, content, reasoning_content, model, tool_name, created_at
       )
       VALUES (
         @role, @content, @reasoningContent, @model, @toolName, @createdAt
       )`,
    )
    .run({
      role: input.role,
      content,
      reasoningContent: input.reasoningContent?.trim() || null,
      model: input.model?.trim() || null,
      toolName: input.toolName?.trim() || null,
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
  userMessage: string;
  events: CoachAgentLoopEvent[];
  model: string;
}): void {
  const db = getPlanDb();
  const writeTurn = db.transaction(() => {
    writeCoachChatTurn(input);
  });
  writeTurn();
}

/** Insert the athlete message and ordered loop events */
function writeCoachChatTurn(input: {
  userMessage: string;
  events: CoachAgentLoopEvent[];
  model: string | null;
  createdAt?: string;
}): void {
  appendCoachChatMessage({
    role: "user",
    content: input.userMessage,
    createdAt: input.createdAt,
  });
  for (const event of input.events) {
    if (event.kind === "assistant") {
      appendCoachChatMessage({
        role: "assistant",
        content: event.content,
        reasoningContent: event.reasoningContent,
        model: input.model,
        createdAt: input.createdAt,
      });
      continue;
    }
    appendCoachChatMessage({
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

/**
 * If older Ask Coach rows omitted mid-loop text or tool steps, rebuild them
 * from the LLM audit log when the athlete messages still match.
 */
function restoreCoachChatLoopFromLogs(): void {
  const rebuilt = rebuildCoachChatTurnsFromLlmLogs();
  if (rebuilt.length === 0) return;

  const current = listCoachChatMessagesRaw();
  const currentUsers = current
    .filter((row) => row.role === "user")
    .map((row) => row.content);
  const rebuiltUsers = rebuilt.map((turn) => turn.userMessage);
  if (
    currentUsers.length !== rebuiltUsers.length ||
    currentUsers.some((text, index) => text !== rebuiltUsers[index])
  ) {
    return;
  }

  const rebuiltRows = flattenRebuiltTurns(rebuilt);
  if (threadSignature(current) === threadSignature(rebuiltRows)) return;

  const db = getPlanDb();
  const replace = db.transaction(() => {
    db.prepare("DELETE FROM coach_messages").run();
    for (const turn of rebuilt) {
      writeCoachChatTurn({
        userMessage: turn.userMessage,
        events: turn.events,
        model: turn.model,
        createdAt: turn.createdAt,
      });
    }
  });
  replace();
}

/** Load the full stored thread without triggering another rebuild */
function listCoachChatMessagesRaw(): CoachChatMessage[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT id, role, content, reasoning_content, model, tool_name, created_at
       FROM coach_messages
       ORDER BY id ASC`,
    )
    .all() as CoachChatRow[];
  return rows.map(mapCoachChatRow);
}

/** Flatten rebuilt turns into comparable role/content rows */
function flattenRebuiltTurns(
  turns: ReturnType<typeof rebuildCoachChatTurnsFromLlmLogs>,
): Array<Pick<CoachChatMessage, "role" | "content" | "toolName">> {
  const rows: Array<Pick<CoachChatMessage, "role" | "content" | "toolName">> =
    [];
  for (const turn of turns) {
    rows.push({ role: "user", content: turn.userMessage, toolName: null });
    for (const event of turn.events) {
      if (event.kind === "assistant") {
        rows.push({
          role: "assistant",
          content: event.content,
          toolName: null,
        });
      } else {
        rows.push({
          role: "tool",
          content: serializeCoachToolStep({
            arguments: event.arguments,
            result: event.result,
          }),
          toolName: event.name,
        });
      }
    }
  }
  return rows;
}

/** Stable signature so rebuild is skipped once the stored thread matches */
function threadSignature(
  rows: Array<Pick<CoachChatMessage, "role" | "content" | "toolName">>,
): string {
  return rows
    .map((row) => `${row.role}\t${row.toolName ?? ""}\t${row.content}`)
    .join("\n");
}
