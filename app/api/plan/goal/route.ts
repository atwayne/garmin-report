import { NextRequest, NextResponse } from "next/server";
import { savePlanGoalFromEventId } from "@/lib/planDb";
import { isPlanGoalReady } from "@/lib/planTypes";

/**
 * PUT /api/plan/goal
 * Links the training plan to an existing Events module race (by eventId).
 */
export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as { eventId?: unknown };
    const eventId =
      typeof body.eventId === "number" && Number.isInteger(body.eventId)
        ? body.eventId
        : Number.NaN;

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return NextResponse.json(
        { error: "Goal requires a valid eventId from the Events module" },
        { status: 400 },
      );
    }

    const saved = savePlanGoalFromEventId(eventId);
    if (!isPlanGoalReady(saved.goal)) {
      return NextResponse.json(
        {
          error:
            "Linked event is incomplete — set distance and a finish goal on the event first",
        },
        { status: 400 },
      );
    }

    return NextResponse.json(saved);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save plan goal";
    const status = message === "Event not found" ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
