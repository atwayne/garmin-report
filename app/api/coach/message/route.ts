import { NextRequest, NextResponse } from "next/server";
import {
  appendCoachChatTurn,
  listCoachChatHistoryForModel,
  listCoachChatMessages,
} from "@/lib/coachChatDb";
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
 * GET /api/coach/message
 * Returns the stored Ask Coach thread so follow-ups and tool steps survive reloads.
 */
export async function GET() {
  try {
    return NextResponse.json({
      messages: listCoachChatMessages(),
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
    };
    const message =
      typeof body.message === "string" ? body.message.trim() : "";
    if (!message) {
      return NextResponse.json(
        { error: "Enter a message for the coach" },
        { status: 400 },
      );
    }

    // Replay recent user/assistant turns so follow-ups stay grounded
    const history = listCoachChatHistoryForModel();
    const result = await sendCoachMessageWithLlm(message, history);

    appendCoachChatTurn({
      userMessage: message,
      events: result.events,
      model: result.model,
    });

    return NextResponse.json({
      reply: result.reply,
      model: result.model,
      memories: listCoachMemoryViews(),
      messages: listCoachChatMessages(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send coach message";
    const status = isLlmProviderConfigError(error) ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
