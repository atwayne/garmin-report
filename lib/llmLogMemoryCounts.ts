import {
  parseCoachMemoryPayload,
  parseCoachMemoryUpdatesFromObject,
} from "@/lib/coachMemoryLlm";

/** Memory deltas parsed from one stored LLM response */
export type LlmLogMemoryCounts = {
  newMemoryCount: number;
  deletedMemoryCount: number;
};

/**
 * Count memory deltas from a one-shot response or an agent tool-call log.
 * Stored on llm_logs so the history list does not need to load body files.
 */
export function memoryCountsFromLog(
  response: string | null,
): LlmLogMemoryCounts {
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
