import { NextRequest, NextResponse } from "next/server";
import { getRunningActivity } from "@/lib/activities";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * GET /api/activities/[id]
 * Returns one running activity with FIT laps and plan-vs-actual when linked, or 404.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const activityId = Number(id);

  if (!Number.isFinite(activityId) || activityId <= 0) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }

  try {
    const activity = getRunningActivity(activityId);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }
    return NextResponse.json(activity);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load activity";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
