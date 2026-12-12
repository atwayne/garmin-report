import { NextResponse } from "next/server";
import { parseCoachMemoryPayload } from "@/lib/coachMemoryLlm";
import { listLlmLogs } from "@/lib/planDb";

/**
 * GET /api/llm-logs
 * Returns newest-first LLM request/response audit entries for the history page.
 * Each entry includes new/deleted memory counts parsed from the stored response.
 */
export async function GET() {
  try {
    const logs = listLlmLogs().map((entry) => {
      // Failed calls have no response body, so both memory counts stay zero
      const updates = entry.response
        ? parseCoachMemoryPayload(entry.response).updates
        : { newMemories: [], outdatedMemoryIds: [] };
      return {
        ...entry,
        newMemoryCount: updates.newMemories.length,
        deletedMemoryCount: updates.outdatedMemoryIds.length,
      };
    });
    return NextResponse.json({ logs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load LLM history";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
