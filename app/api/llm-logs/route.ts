import { NextResponse } from "next/server";
import { listLlmLogs } from "@/lib/llmLogDb";

/**
 * GET /api/llm-logs
 * Returns newest-first LLM audit metadata for the history list.
 * Prompt/response bodies stay on disk until a card is expanded.
 */
export async function GET() {
  try {
    return NextResponse.json({ logs: listLlmLogs() });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load LLM history";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
