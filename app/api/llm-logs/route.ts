import { NextResponse } from "next/server";
import { listLlmLogs } from "@/lib/planDb";

/**
 * GET /api/llm-logs
 * Returns newest-first LLM request/response audit entries for the history page.
 */
export async function GET() {
  try {
    const logs = listLlmLogs();
    return NextResponse.json({ logs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load LLM history";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
