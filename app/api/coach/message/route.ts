import { NextRequest, NextResponse } from "next/server";
import { listCoachMemories, isCoachMemoryExpired } from "@/lib/coachMemoryDb";
import {
  formatGoalLine,
  isLlmProviderConfigError,
  sendCoachMessageWithLlm,
} from "@/lib/llm";
import { readSavedTrainingPlan } from "@/lib/planDb";

/**
 * POST /api/coach/message
 * Sends a Tell Coach message to the LLM and returns the reply plus current memories.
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

    // Attach the current plan goal when one is saved so replies stay grounded
    const saved = readSavedTrainingPlan();
    const contextLines: string[] = [];
    if (saved.goal.eventName.trim() && saved.goal.eventDate.trim()) {
      contextLines.push(`Current plan goal: ${formatGoalLine(saved.goal)}`);
    }
    if (saved.plan?.summary?.trim()) {
      contextLines.push(`Current plan summary: ${saved.plan.summary.trim()}`);
    }

    const result = await sendCoachMessageWithLlm(
      message,
      contextLines.length > 0 ? contextLines.join("\n") : null,
    );

    const memories = listCoachMemories().map((memory) => ({
      ...memory,
      expired: isCoachMemoryExpired(memory.expiresAt),
    }));

    return NextResponse.json({
      reply: result.reply,
      model: result.model,
      memories,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send coach message";
    const status = isLlmProviderConfigError(error) ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
