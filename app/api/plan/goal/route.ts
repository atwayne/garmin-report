import { NextRequest, NextResponse } from "next/server";
import { savePlanGoal } from "@/lib/planDb";
import {
  isPlanGoalReady,
  type PlanGoal,
} from "@/lib/planTypes";

/**
 * PUT /api/plan/goal
 * Saves the fixed race goal line (event name, date, target time).
 */
export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<PlanGoal>;
    const goal: PlanGoal = {
      eventName: typeof body.eventName === "string" ? body.eventName : "",
      eventDate: typeof body.eventDate === "string" ? body.eventDate : "",
      targetTime: typeof body.targetTime === "string" ? body.targetTime : "",
    };

    if (!isPlanGoalReady(goal)) {
      return NextResponse.json(
        {
          error:
            "Goal needs an event name, YYYY-MM-DD date, and H:MM:SS target time",
        },
        { status: 400 },
      );
    }

    const saved = savePlanGoal(goal);
    return NextResponse.json(saved);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save plan goal";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
