import { NextRequest, NextResponse } from "next/server";
import { getRunningActivity } from "@/lib/activities";
import {
  readCoachAnalysis,
  writeCoachAnalysis,
} from "@/lib/coachStorage";
import {
  analyseActivityWithLlm,
  isLlmProviderConfigError,
} from "@/lib/llm";
import { listActivityFueling } from "@/lib/fuelingDb";
import { formatActivityFuelingPrompt } from "@/lib/fuelingTypes";
import { getActivityNote, getActivityPlan } from "@/lib/planDb";
import {
  formatAssociatedPlan,
  loadCoachAnalyseContext,
  localIsoDate,
} from "@/lib/planRefreshContext";
import type { CoachAnalyseContextOptions } from "@/lib/planTypes";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Shared id validation for analyse/save routes */
function parseActivityId(id: string): number | null {
  const activityId = Number(id);
  if (!Number.isFinite(activityId) || activityId <= 0) return null;
  return activityId;
}

/** Coerce a JSON body flag into a boolean (missing → false) */
function readFlag(value: unknown): boolean {
  return value === true;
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
 * Generates a new LLM coach write-up when none is saved yet.
 * Optional body flags attach previous-3-day health/workouts and today's plan.
 */
export async function POST(request: NextRequest, context: RouteContext) {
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

    const body = (await request.json().catch(() => ({}))) as {
      includeHealth?: unknown;
      includeWorkouts?: unknown;
      includePlan?: unknown;
    };
    const options: CoachAnalyseContextOptions = {
      includeHealth: readFlag(body.includeHealth),
      includeWorkouts: readFlag(body.includeWorkouts),
      includePlan: readFlag(body.includePlan),
    };

    // Anchor previous-3-day context on the activity date when available
    const anchorDate = activity.calendarDate?.trim() || localIsoDate();
    const loaded =
      options.includeHealth || options.includeWorkouts || options.includePlan
        ? loadCoachAnalyseContext(options, anchorDate, activityId)
        : null;

    // Always attach a saved athlete note when present (optional context flags do not gate it)
    const athleteNote = getActivityNote(activityId);
    // Always attach a manually associated scheduled plan when present
    const associatedPlan = getActivityPlan(activityId);
    const associatedPlanText = associatedPlan
      ? formatAssociatedPlan(associatedPlan)
      : null;
    // Always attach recorded gels / water when present (optional flags do not gate it)
    const fuelingText = formatActivityFuelingPrompt(
      listActivityFueling(activityId),
    );

    const result = await analyseActivityWithLlm(activity, {
      workoutsText: loaded?.workoutsText ?? null,
      healthText: loaded?.healthText ?? null,
      // Skip the calendar-day fallback when a manual association is already attached
      planText: associatedPlanText ? null : (loaded?.planText ?? null),
      associatedPlanText,
      athleteNote,
      fuelingText,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to analyse activity";
    const status = isLlmProviderConfigError(error) ? 503 : 500;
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
