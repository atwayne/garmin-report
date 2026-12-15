import { NextRequest, NextResponse } from "next/server";
import { getRunningActivity } from "@/lib/activities";
import {
  createActivityFueling,
  listActivityFueling,
  listFuelGels,
} from "@/lib/fuelingDb";
import {
  isActivityFuelingInputReady,
  parseActivityFuelingInput,
} from "@/lib/fuelingTypes";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Shared id validation for workout fueling routes */
function parseActivityId(id: string): number | null {
  const activityId = Number(id);
  if (!Number.isFinite(activityId) || activityId <= 0) return null;
  return activityId;
}

/**
 * GET /api/activities/[id]/fueling
 * Returns recorded fueling plus the gel catalog for the detail-page editor.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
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

    return NextResponse.json({
      entries: listActivityFueling(activityId),
      gels: listFuelGels(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load workout fueling";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/activities/[id]/fueling
 * Adds a gel serving log or a water intake log for this workout.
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

    const body = (await request.json()) as Record<string, unknown>;
    const input = parseActivityFuelingInput(body);

    if (!isActivityFuelingInputReady(input)) {
      return NextResponse.json(
        {
          error:
            "Fueling needs a saved gel and servings, or a water amount in ml, with an optional distance in km",
        },
        { status: 400 },
      );
    }

    const entry = createActivityFueling(activityId, input);
    return NextResponse.json(
      {
        entry,
        entries: listActivityFueling(activityId),
        gels: listFuelGels(),
      },
      { status: 201 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save workout fueling";
    const status = message === "Gel not found" ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
