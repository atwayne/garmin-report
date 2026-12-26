import { NextResponse } from "next/server";
import {
  parseCoachMemoryPayload,
  parseCoachMemoryUpdatesFromObject,
} from "@/lib/coachMemoryLlm";
import { listLlmLogs } from "@/lib/planDb";

/** Count memory deltas from a one-shot response or an agent tool-call log */
function memoryCountsFromLog(response: string | null): {
  newMemoryCount: number;
  deletedMemoryCount: number;
} {
  if (!response) {
    return { newMemoryCount: 0, deletedMemoryCount: 0 };
  }

  try {
    const parsed = JSON.parse(response) as {
      tool_calls?: Array<{ name?: string; arguments?: string }>;
    };
    if (Array.isArray(parsed.tool_calls)) {
      let newMemoryCount = 0;
      let deletedMemoryCount = 0;
      for (const call of parsed.tool_calls) {
        if (call.name !== "update_memories") continue;
        let args: unknown = {};
        try {
          args = JSON.parse(call.arguments || "{}") as unknown;
        } catch {
          args = {};
        }
        const updates = parseCoachMemoryUpdatesFromObject(args);
        newMemoryCount += updates.newMemories.length;
        deletedMemoryCount += updates.outdatedMemoryIds.length;
      }
      return { newMemoryCount, deletedMemoryCount };
    }
  } catch {
    // Fall through to the Markdown / JSON memory protocol used by one-shot flows
  }

  const updates = parseCoachMemoryPayload(response).updates;
  return {
    newMemoryCount: updates.newMemories.length,
    deletedMemoryCount: updates.outdatedMemoryIds.length,
  };
}

/**
 * GET /api/llm-logs
 * Returns newest-first LLM request/response audit entries for the history page.
 * Each entry includes new/deleted memory counts parsed from the stored response.
 */
export async function GET() {
  try {
    const logs = listLlmLogs().map((entry) => {
      const counts = memoryCountsFromLog(entry.response);
      return {
        ...entry,
        newMemoryCount: counts.newMemoryCount,
        deletedMemoryCount: counts.deletedMemoryCount,
      };
    });
    return NextResponse.json({ logs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load LLM history";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
