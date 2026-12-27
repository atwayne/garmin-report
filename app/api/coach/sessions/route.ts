import { NextResponse } from "next/server";
import {
  ensureCoachChatSessions,
  listCoachChatSessions,
  startCoachChatSession,
} from "@/lib/coachChatDb";

/**
 * GET /api/coach/sessions
 * Lists Ask Coach conversations, creating a blank session when none exist.
 */
export async function GET() {
  try {
    return NextResponse.json({
      sessions: ensureCoachChatSessions(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load coach sessions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/coach/sessions
 * Starts a new Ask Coach conversation, reusing an empty session when one exists.
 */
export async function POST() {
  try {
    const session = startCoachChatSession();
    return NextResponse.json(
      {
        session,
        sessions: listCoachChatSessions(),
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to start a coach session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
