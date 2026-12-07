import { NextRequest, NextResponse } from "next/server";
import { getRunningActivity } from "@/lib/activities";
import { analyseActivityWithDeepseek } from "@/lib/deepseekCoach";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * POST /api/activities/[id]/analyse
 * Sends this activity's workout metrics to DeepSeek and returns coach feedback.
 */
export async function POST(_request: NextRequest, context: RouteContext) {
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

    const result = await analyseActivityWithDeepseek(activity);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to analyse activity";
    const status = message.includes("DEEPSEEK_API_KEY") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
