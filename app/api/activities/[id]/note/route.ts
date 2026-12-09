import { NextRequest, NextResponse } from "next/server";
import { getRunningActivity } from "@/lib/activities";
import { getActivityNote, setActivityNote } from "@/lib/planDb";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Shared id validation for note routes */
function parseActivityId(id: string): number | null {
  const activityId = Number(id);
  if (!Number.isFinite(activityId) || activityId <= 0) return null;
  return activityId;
}

/**
 * GET /api/activities/[id]/note
 * Returns the saved athlete note for this workout when present.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const activityId = parseActivityId(id);

  if (activityId == null) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }

  try {
    // Confirm the activity exists before reading the note table
    const activity = getRunningActivity(activityId);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }

    const note = getActivityNote(activityId);
    return NextResponse.json({ note });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load workout note";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PUT /api/activities/[id]/note
 * Saves (or clears) the athlete note for this workout.
 * Empty body note deletes any existing note.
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

    const body = (await request.json()) as { note?: unknown };
    if (typeof body.note !== "string") {
      return NextResponse.json(
        { error: "Missing note string to save" },
        { status: 400 },
      );
    }

    const saved = setActivityNote(activityId, body.note);
    return NextResponse.json({
      note: saved.note,
      updatedAt: saved.updatedAt,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save workout note";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
