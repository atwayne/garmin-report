import type { CoachAgentLoopEvent } from "@/lib/llm/agent";
import { listLlmLogs } from "@/lib/planDb";

/** Marker that a logged request belongs to the tool-using Ask Coach agent */
const COACH_AGENT_TOOLS_MARKER = "[tools]\nlist_workouts";

/** One reconstructed Ask Coach turn from the LLM audit log */
export type RebuiltCoachChatTurn = {
  userMessage: string;
  events: CoachAgentLoopEvent[];
  model: string | null;
  createdAt: string;
};

/** Parsed assistant payload from a tool-round or final-answer log */
type ParsedCoachLogResponse = {
  content: string | null;
  toolCalls: Array<{ id: string; name: string; arguments: string }>;
};

/** One `[role]` block from the readable LLM request log */
type LoggedRequestBlock = {
  role: string;
  body: string;
};

/**
 * Rebuild Ask Coach turns from tool-enabled coach logs.
 * Used to restore loop text that older threads never stored.
 */
export function rebuildCoachChatTurnsFromLlmLogs(): RebuiltCoachChatTurn[] {
  const logs = listLlmLogs(500)
    .filter(
      (entry) =>
        entry.source === "coach" &&
        (entry.request || "").includes(COACH_AGENT_TOOLS_MARKER) &&
        Boolean(entry.response),
    )
    .slice()
    .reverse();

  const turns: RebuiltCoachChatTurn[] = [];
  let current: typeof logs = [];

  for (const log of logs) {
    current.push(log);
    const parsed = parseCoachLogResponse(log.response ?? "");
    // A response without tool calls closes the athlete's turn
    if (parsed.toolCalls.length === 0) {
      const rebuilt = rebuildTurnFromLogs(current);
      if (rebuilt) turns.push(rebuilt);
      current = [];
    }
  }

  return turns;
}

/** Convert one closed sequence of agent logs into a chat turn */
function rebuildTurnFromLogs(
  logs: Array<{
    request: string;
    response: string | null;
    model: string | null;
    createdAt: string;
  }>,
): RebuiltCoachChatTurn | null {
  if (logs.length === 0) return null;
  const userMessage = readLatestUserMessage(logs[0].request);
  if (!userMessage) return null;

  const events: CoachAgentLoopEvent[] = [];
  for (let index = 0; index < logs.length; index += 1) {
    const parsed = parseCoachLogResponse(logs[index].response ?? "");
    if (parsed.content) {
      events.push({
        kind: "assistant",
        content: parsed.content,
        reasoningContent: null,
      });
    }
    if (parsed.toolCalls.length === 0) continue;

    const nextRequest = logs[index + 1]?.request ?? "";
    const results = readToolResults(nextRequest);
    for (const call of parsed.toolCalls) {
      events.push({
        kind: "tool",
        name: call.name,
        arguments: call.arguments,
        result: results.get(call.id) ?? "",
      });
    }
  }

  if (events.length === 0) return null;
  const last = logs[logs.length - 1];
  return {
    userMessage,
    events,
    model: last.model,
    createdAt: last.createdAt,
  };
}

/** Parse a stored response as either a tool-round JSON blob or final Markdown */
function parseCoachLogResponse(response: string): ParsedCoachLogResponse {
  const trimmed = response.trim();
  if (!trimmed) return { content: null, toolCalls: [] };
  try {
    const parsed = JSON.parse(trimmed) as {
      content?: unknown;
      tool_calls?: Array<{
        id?: unknown;
        name?: unknown;
        arguments?: unknown;
      }>;
    };
    if (parsed && Array.isArray(parsed.tool_calls)) {
      return {
        content:
          typeof parsed.content === "string" && parsed.content.trim()
            ? parsed.content.trim()
            : null,
        toolCalls: parsed.tool_calls
          .filter(
            (call) =>
              typeof call.id === "string" && typeof call.name === "string",
          )
          .map((call) => ({
            id: call.id as string,
            name: call.name as string,
            arguments:
              typeof call.arguments === "string" ? call.arguments : "{}",
          })),
      };
    }
  } catch {
    // Final answers are stored as plain Markdown, not JSON
  }
  return { content: trimmed, toolCalls: [] };
}

/** Read the latest athlete message from a logged agent request */
function readLatestUserMessage(request: string): string | null {
  const users = splitLoggedRequest(request).filter(
    (block) => block.role === "user",
  );
  const latest = users.at(-1)?.body.trim() ?? "";
  return latest || null;
}

/** Map tool_call_id → result text from the following agent request */
function readToolResults(request: string): Map<string, string> {
  const results = new Map<string, string>();
  for (const block of splitLoggedRequest(request)) {
    if (block.role !== "tool") continue;
    const match = block.body.match(/^tool_call_id=([^\n]+)\n?([\s\S]*)$/);
    if (!match) continue;
    results.set(match[1].trim(), match[2].trim());
  }
  return results;
}

/** Split the readable request log back into role blocks */
function splitLoggedRequest(request: string): LoggedRequestBlock[] {
  return request
    .split(/\n\n(?=\[(?:system|user|assistant|tool|tools)\])/)
    .map((chunk) => {
      const match = chunk.match(
        /^\[(system|user|assistant|tool|tools)\]\n?([\s\S]*)$/,
      );
      if (!match) return null;
      return { role: match[1], body: match[2] };
    })
    .filter((block): block is LoggedRequestBlock => block != null);
}
