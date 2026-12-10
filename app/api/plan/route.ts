import { NextRequest, NextResponse } from "next/server";
import {
  listCompletedPlanDates,
  readSavedTrainingPlan,
  saveStructuredPlan,
} from "@/lib/planDb";
import { toLocalDateString } from "@/lib/format";
import type { StructuredTrainingPlan } from "@/lib/planTypes";

/**
 * GET /api/plan
 * Returns the saved goal, preferences, structured plan, chat history,
 * and planned dates already linked to recorded activities (for overview).
 */
export async function GET() {
  try {
    const saved = readSavedTrainingPlan();
    const today = toLocalDateString(new Date());
    // Cover a little history + the upcoming window so "today done" is accurate
    const completedFrom = saved.plan?.upcomingDays[0]?.date ?? today;
    const completedTo =
      saved.plan?.upcomingDays[saved.plan.upcomingDays.length - 1]?.date ??
      today;
    // Also include today when the window somehow excludes it
    const from = completedFrom < today ? completedFrom : today;
    const to = completedTo > today ? completedTo : today;
    const completedPlanDates = listCompletedPlanDates(from, to);

    return NextResponse.json({
      ...saved,
      completedPlanDates,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load training plan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PUT /api/plan
 * Persists (or updates) a structured plan payload in SQLite.
 */
export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      plan?: unknown;
      model?: unknown;
    };

    if (!body.plan || typeof body.plan !== "object") {
      return NextResponse.json(
        { error: "Missing plan object to save" },
        { status: 400 },
      );
    }

    const plan = body.plan as StructuredTrainingPlan;
    if (!Array.isArray(plan.phases) || !Array.isArray(plan.upcomingDays)) {
      return NextResponse.json(
        { error: "Plan must include phases and upcomingDays arrays" },
        { status: 400 },
      );
    }

    const model = typeof body.model === "string" ? body.model.trim() : null;
    const saved = saveStructuredPlan(plan, model);
    return NextResponse.json(saved);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save training plan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
