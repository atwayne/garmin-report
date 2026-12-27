import { NextResponse } from "next/server";
import { getLlmLog } from "@/lib/llmLogDb";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Parse the path id into a positive integer log id */
function parseLogId(raw: string): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

/**
 * GET /api/llm-logs/[id]
 * Returns one audit entry with assembled request/response bodies from disk.
 */
export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const logId = parseLogId(rawId);
    if (logId == null) {
      return NextResponse.json({ error: "Invalid LLM log id" }, { status: 400 });
    }

    const log = getLlmLog(logId);
    if (!log) {
      return NextResponse.json({ error: "LLM log not found" }, { status: 404 });
    }

    return NextResponse.json({ log });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load LLM history entry";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
