import { NextRequest, NextResponse } from "next/server";
import { getRunningActivity } from "@/lib/activities";
import {
  readCoachAnalysis,
  writeCoachAnalysis,
} from "@/lib/coachStorage";
import { analyseActivityWithDeepseek } from "@/lib/deepseekCoach";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Shared id validation for analyse/save routes */
function parseActivityId(id: string): number | null {
  const activityId = Number(id);
  if (!Number.isFinite(activityId) || activityId <= 0) return null;
  return activityId;
}

/**
 * GET /api/activities/[id]/analyse
 * Returns a previously saved coach markdown when present.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const activityId = parseActivityId(id);

  if (activityId == null) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }

  try {
    // Confirm the activity exists before checking the coach folder
    const activity = getRunningActivity(activityId);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }

    const saved = await readCoachAnalysis(activityId);
    if (!saved) {
      return NextResponse.json({ exists: false });
    }

    return NextResponse.json({
      exists: true,
      analysis: saved.analysis,
      model: saved.model,
      savedAt: saved.savedAt,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load coach analysis";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/activities/[id]/analyse
 * Generates a new DeepSeek coach write-up when none is saved yet.
 */
export async function POST(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const activityId = parseActivityId(id);

  if (activityId == null) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }

  try {
    const activity = getRunningActivity(activityId);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }

    // Keep Analyse one-shot until the saved file is removed manually
    const existing = await readCoachAnalysis(activityId);
    if (existing) {
      return NextResponse.json(
        {
          error: "Coach analysis already saved for this activity",
          analysis: existing.analysis,
          model: existing.model,
          savedAt: existing.savedAt,
        },
        { status: 409 },
      );
    }

    const result = await analyseActivityWithDeepseek(activity);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to analyse activity";
    const status = message.includes("DEEPSEEK_API_KEY") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

/**
 * PUT /api/activities/[id]/analyse
 * Saves an unsaved coach response into garmin-data/coach/{id}.md.
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const activityId = parseActivityId(id);

  if (activityId == null) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }

  try {
    const activity = getRunningActivity(activityId);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }

    const existing = await readCoachAnalysis(activityId);
    if (existing) {
      return NextResponse.json(
        { error: "Coach analysis already saved for this activity" },
        { status: 409 },
      );
    }

    const body = (await request.json()) as {
      analysis?: unknown;
      model?: unknown;
    };
    const analysis =
      typeof body.analysis === "string" ? body.analysis.trim() : "";
    const model = typeof body.model === "string" ? body.model.trim() : null;

    if (!analysis) {
      return NextResponse.json(
        { error: "Missing analysis markdown to save" },
        { status: 400 },
      );
    }

    const saved = await writeCoachAnalysis(activityId, analysis, model);
    return NextResponse.json({
      exists: true,
      analysis: saved.analysis,
      model: saved.model,
      savedAt: saved.savedAt,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save coach analysis";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
