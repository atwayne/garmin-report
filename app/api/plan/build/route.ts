import { NextRequest, NextResponse } from "next/server";
import { buildTrainingPlanWithDeepseek } from "@/lib/deepseekPlan";
import {
  appendPlanMessage,
  listRecentPlanMessages,
  readSavedTrainingPlan,
  saveStructuredPlan,
} from "@/lib/planDb";
import { isPlanReadyToBuild } from "@/lib/planTypes";

/**
 * POST /api/plan/build
 * Builds or refines a structured training plan via DeepSeek, then upserts it.
 * Optional `message` is athlete feedback / extra notes included in the prompt.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      message?: unknown;
      /** When false, keep the generated plan unsaved (default: save) */
      save?: unknown;
    };

    const message =
      typeof body.message === "string" ? body.message.trim() : "";
    const shouldSave = body.save !== false;

    const saved = readSavedTrainingPlan();
    if (!isPlanReadyToBuild(saved.goal, saved.preferences)) {
      return NextResponse.json(
        {
          error:
            "Save a complete goal and workout preferences before building a plan",
        },
        { status: 400 },
      );
    }

    // Persist athlete feedback before calling the model so history stays complete
    if (message) {
      appendPlanMessage("user", message);
    }

    const recentMessages = listRecentPlanMessages(20);
    const result = await buildTrainingPlanWithDeepseek({
      goal: saved.goal,
      preferences: saved.preferences,
      extraNotes: message,
      existingPlan: saved.plan,
      messages: recentMessages,
    });

    // Store a short assistant acknowledgement for the chat timeline
    appendPlanMessage(
      "assistant",
      saved.plan
        ? "Updated the training plan based on your feedback."
        : "Built a new structured training plan.",
    );

    if (shouldSave) {
      const next = saveStructuredPlan(result.plan, result.model);
      return NextResponse.json({
        ...next,
        plan: result.plan,
        model: result.model,
      });
    }

    const withMessages = readSavedTrainingPlan();
    return NextResponse.json({
      ...withMessages,
      plan: result.plan,
      model: result.model,
      updatedAt: withMessages.updatedAt,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to build training plan";
    const status = message.includes("DEEPSEEK_API_KEY") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
