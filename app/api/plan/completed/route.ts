import { NextResponse } from "next/server";
import { listRecentWorkoutSummaries } from "@/lib/formatRecentWorkouts";
import { lastThreeDaysRange } from "@/lib/planRefreshContext";

/**
 * GET /api/plan/completed
 * Running activities from the last three local calendar days,
 * described with the same compact lines as formatRecentWorkouts.
 */
export async function GET() {
  try {
    const { from, to } = lastThreeDaysRange();
    const activities = listRecentWorkoutSummaries(from, to);
    return NextResponse.json({ from, to, activities });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to load completed activities";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
