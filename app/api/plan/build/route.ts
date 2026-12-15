import { NextRequest, NextResponse } from "next/server";
import {
  buildTrainingPlanWithLlm,
  isLlmProviderConfigError,
  parseStructuredTrainingPlan,
} from "@/lib/llm";
import { listRaceEvents } from "@/lib/eventDb";
import {
  appendPlanMessage,
  readSavedTrainingPlan,
  saveStructuredPlan,
} from "@/lib/planDb";
import { loadPlanRefreshContext } from "@/lib/planRefreshContext";
import {
  isPlanReadyToBuild,
  type PlanBuildMode,
  type PlanRefreshContextOptions,
  type StructuredTrainingPlan,
} from "@/lib/planTypes";

/** Coerce a JSON body flag into a boolean (missing → false) */
function readFlag(value: unknown): boolean {
  return value === true;
}

/**
 * Prefer an unsaved on-screen draft when the client sends one; otherwise
 * fall back to the SQLite plan. Invalid drafts are ignored.
 */
function resolveExistingPlan(
  savedPlan: StructuredTrainingPlan | null,
  draft: unknown,
): StructuredTrainingPlan | null {
  if (draft == null) return savedPlan;
  try {
    return parseStructuredTrainingPlan(JSON.stringify(draft));
  } catch {
    return savedPlan;
  }
}

/**
 * POST /api/plan/build
 * Builds, refines, or lightly refreshes a structured training plan via the LLM.
 * Optional `message` is athlete feedback / extra notes included in the prompt.
 * Refresh mode keeps phases and retunes upcomingDays using optional Garmin context.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      message?: unknown;
      /** When false, keep the generated plan unsaved (default: save) */
      save?: unknown;
      /** "refresh" retunes the next 7 days without a phase rewrite */
      mode?: unknown;
      /** Optional unsaved draft to refine/refresh instead of SQLite plan */
      plan?: unknown;
      includeWorkouts?: unknown;
      includeSleep?: unknown;
      includeHrv?: unknown;
    };

    const message =
      typeof body.message === "string" ? body.message.trim() : "";
    const shouldSave = body.save !== false;
    const mode: PlanBuildMode =
      body.mode === "refresh" ? "refresh" : "build";

    const refreshOptions: PlanRefreshContextOptions = {
      includeWorkouts: readFlag(body.includeWorkouts),
      includeSleep: readFlag(body.includeSleep),
      includeHrv: readFlag(body.includeHrv),
    };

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

    const existingPlan = resolveExistingPlan(saved.plan, body.plan);

    // Refresh needs an existing plan skeleton so phases can be preserved
    if (mode === "refresh" && !existingPlan) {
      return NextResponse.json(
        {
          error:
            "Build a plan first before refreshing the upcoming 7 days",
        },
        { status: 400 },
      );
    }

    // Persist athlete feedback before calling the model so history stays complete
    if (message) {
      appendPlanMessage("user", message);
    }

    // Pull optional Garmin history only for the metrics the athlete opted into
    const refreshContext =
      mode === "refresh" &&
      (refreshOptions.includeWorkouts ||
        refreshOptions.includeSleep ||
        refreshOptions.includeHrv)
        ? loadPlanRefreshContext(refreshOptions)
        : null;

    // Include the Events module calendar so the coach can schedule around races
    const events = listRaceEvents();

    // Only send this request's note to the model — stored plan_messages are UI history
    const result = await buildTrainingPlanWithLlm({
      goal: saved.goal,
      preferences: saved.preferences,
      extraNotes: message,
      existingPlan,
      messages: [],
      mode,
      events,
      context: refreshContext
        ? {
            workoutsText: refreshContext.workoutsText,
            sleepText: refreshContext.sleepText,
            hrvText: refreshContext.hrvText,
          }
        : undefined,
    });

    // Store a short assistant acknowledgement for the chat timeline
    appendPlanMessage(
      "assistant",
      mode === "refresh"
        ? "Refreshed the upcoming 7 days based on recent training (phases unchanged)."
        : existingPlan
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
    const status = isLlmProviderConfigError(error) ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
