import { NextRequest, NextResponse } from "next/server";
import {
  appendCoachChatTurn,
  ensureCoachChatSessions,
  getCoachChatSession,
  listCoachChatHistoryForModel,
  listCoachChatMessages,
  listCoachChatSessions,
} from "@/lib/coachChatDb";
import { parseCoachChatSessionId } from "@/lib/coachChatTypes";
import { listCoachMemories, isCoachMemoryExpired } from "@/lib/coachMemoryDb";
import { isLlmProviderConfigError, sendCoachMessageWithLlm } from "@/lib/llm";

/** Memories payload shared by GET thread loads and POST replies */
function listCoachMemoryViews() {
  return listCoachMemories().map((memory) => ({
    ...memory,
    expired: isCoachMemoryExpired(memory.expiresAt),
  }));
}

/**
 * Resolve the session for this chat request.
 * Missing ids fall back to the newest session so older clients still load.
 */
function resolveCoachChatSession(rawId: unknown) {
  const sessionId = parseCoachChatSessionId(rawId);
  if (sessionId != null) {
    return getCoachChatSession(sessionId);
  }
  const sessions = ensureCoachChatSessions();
  return sessions[0] ?? null;
}

/**
 * GET /api/coach/message
 * Returns the stored Ask Coach thread for one session so follow-ups survive reloads.
 */
export async function GET(request: NextRequest) {
  try {
    const session = resolveCoachChatSession(
      request.nextUrl.searchParams.get("sessionId"),
    );
    if (!session) {
      return NextResponse.json(
        { error: "Coach session not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      sessionId: session.id,
      session,
      messages: listCoachChatMessages(session.id),
      memories: listCoachMemoryViews(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load coach chat";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/coach/message
 * Sends an Ask Coach message through the tool-using coach agent.
 * Persists the athlete turn and every loop event after a successful answer.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      message?: unknown;
      sessionId?: unknown;
    };
    const message =
      typeof body.message === "string" ? body.message.trim() : "";
    if (!message) {
      return NextResponse.json(
        { error: "Enter a message for the coach" },
        { status: 400 },
      );
    }

    const sessionId = parseCoachChatSessionId(body.sessionId);
    if (sessionId == null) {
      return NextResponse.json(
        { error: "Choose a coach session" },
        { status: 400 },
      );
    }

    const session = getCoachChatSession(sessionId);
    if (!session) {
      return NextResponse.json(
        { error: "Coach session not found" },
        { status: 404 },
      );
    }

    // Replay recent user/assistant turns from this session only
    const history = listCoachChatHistoryForModel(session.id);
    const result = await sendCoachMessageWithLlm(message, history);

    appendCoachChatTurn({
      sessionId: session.id,
      userMessage: message,
      events: result.events,
      model: result.model,
    });

    const updatedSession = getCoachChatSession(session.id);
    return NextResponse.json({
      reply: result.reply,
      model: result.model,
      memories: listCoachMemoryViews(),
      sessionId: session.id,
      session: updatedSession,
      sessions: listCoachChatSessions(),
      messages: listCoachChatMessages(session.id),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send coach message";
    const status = isLlmProviderConfigError(error) ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
