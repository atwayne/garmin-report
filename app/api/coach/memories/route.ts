import { NextResponse } from "next/server";
import {
  isCoachMemoryExpired,
  listCoachMemories,
} from "@/lib/coachMemoryDb";

/**
 * GET /api/coach/memories
 * Lists non-deleted training memories for the desktop Coach page.
 */
export async function GET() {
  try {
    const memories = listCoachMemories().map((memory) => ({
      ...memory,
      expired: isCoachMemoryExpired(memory.expiresAt),
    }));
    return NextResponse.json({ memories });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load coach memories";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
