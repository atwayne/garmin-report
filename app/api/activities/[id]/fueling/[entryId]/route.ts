import { NextRequest, NextResponse } from "next/server";
import { getRunningActivity } from "@/lib/activities";
import {
  deleteActivityFueling,
  listActivityFueling,
  listFuelGels,
  updateActivityFueling,
} from "@/lib/fuelingDb";
import {
  isActivityFuelingInputReady,
  parseActivityFuelingInput,
} from "@/lib/fuelingTypes";

type RouteContext = {
  params: Promise<{ id: string; entryId: string }>;
};

/** Shared id validation for workout fueling routes */
function parseActivityId(id: string): number | null {
  const activityId = Number(id);
  if (!Number.isFinite(activityId) || activityId <= 0) return null;
  return activityId;
}

/** Parse the path id into a positive integer fueling entry id */
function parseEntryId(raw: string): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

/**
 * PUT /api/activities/[id]/fueling/[entryId]
 * Updates quantity, optional distance, gel selection, or water amount.
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  const { id, entryId: rawEntryId } = await context.params;
  const activityId = parseActivityId(id);
  const entryId = parseEntryId(rawEntryId);

  if (activityId == null) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }
  if (entryId == null) {
    return NextResponse.json({ error: "Invalid fueling entry id" }, { status: 400 });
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

    const entry = updateActivityFueling(activityId, entryId, input);
    return NextResponse.json({
      entry,
      entries: listActivityFueling(activityId),
      gels: listFuelGels(),
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to update workout fueling";
    const status =
      message === "Fueling entry not found"
        ? 404
        : message === "Gel not found"
          ? 400
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

/**
 * DELETE /api/activities/[id]/fueling/[entryId]
 * Removes one recorded fueling entry from this workout.
 */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id, entryId: rawEntryId } = await context.params;
  const activityId = parseActivityId(id);
  const entryId = parseEntryId(rawEntryId);

  if (activityId == null) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }
  if (entryId == null) {
    return NextResponse.json({ error: "Invalid fueling entry id" }, { status: 400 });
  }

  try {
    const activity = getRunningActivity(activityId);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }

    deleteActivityFueling(activityId, entryId);
    return NextResponse.json({
      ok: true,
      entries: listActivityFueling(activityId),
      gels: listFuelGels(),
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to delete workout fueling";
    const status = message === "Fueling entry not found" ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
