import { NextRequest, NextResponse } from "next/server";
import { getRunningActivity } from "@/lib/activities";
import { getActivityTags, setActivityTags } from "@/lib/tagDb";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Shared id validation for tag routes */
function parseActivityId(id: string): number | null {
  const activityId = Number(id);
  if (!Number.isFinite(activityId) || activityId <= 0) return null;
  return activityId;
}

/**
 * GET /api/activities/[id]/tags
 * Returns the tags assigned to this workout.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const activityId = parseActivityId(id);

  if (activityId == null) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }

  try {
    // Confirm the activity exists before reading the tag junction table
    const activity = getRunningActivity(activityId);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }

    const tags = getActivityTags(activityId);
    return NextResponse.json({ tags });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load workout tags";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PUT /api/activities/[id]/tags
 * Replaces the full tag set for this workout.
 * Body: { tags: string[] } — case-insensitive duplicates are merged.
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

    const body = (await request.json()) as { tags?: unknown };
    if (!Array.isArray(body.tags)) {
      return NextResponse.json(
        { error: "Missing tags array to save" },
        { status: 400 },
      );
    }

    // Reject non-string entries so the DB never sees unexpected types
    if (!body.tags.every((tag) => typeof tag === "string")) {
      return NextResponse.json(
        { error: "Each tag must be a string" },
        { status: 400 },
      );
    }

    const tags = setActivityTags(activityId, body.tags);
    return NextResponse.json({ tags });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save workout tags";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
