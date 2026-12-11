import { NextResponse } from "next/server";
import {
  getRunningActivityDateBounds,
  listRunningActivities,
} from "@/lib/activities";
import { listDistanceGoalTargets } from "@/lib/distanceGoalDb";
import {
  endOfWeekSunday,
  startOfWeekMonday,
} from "@/lib/trainingLog";
import { toLocalDateString } from "@/lib/format";

/**
 * Serialize weekly goal targets as a plain object for JSON.
 * Keys are Monday YYYY-MM-DD; values are target meters.
 */
function weeklyGoalsPayload(): Record<string, number> {
  const targets = listDistanceGoalTargets("week");
  const payload: Record<string, number> = {};
  for (const [start, meters] of targets) {
    payload[start] = meters;
  }
  return payload;
}

/**
 * GET /api/training-log
 * Returns every running activity from the earliest recorded Monday
 * through the end of the current Mon–Sun week (for the weekly calendar),
 * plus any weekly distance-goal targets for progress indicators (#22).
 */
export async function GET() {
  try {
    const bounds = getRunningActivityDateBounds();
    const now = new Date();
    const rangeTo = toLocalDateString(endOfWeekSunday(now));
    const weeklyGoals = weeklyGoalsPayload();

    // Empty history still returns the current week shell to the UI
    if (!bounds) {
      const rangeFrom = toLocalDateString(startOfWeekMonday(now));
      return NextResponse.json({
        from: rangeFrom,
        to: rangeTo,
        activities: [],
        totals: {
          count: 0,
          totalDistanceM: 0,
          totalDurationS: 0,
          totalCalories: 0,
          totalElevationGainM: 0,
          avgPaceSPerKm: null,
          avgHr: null,
        },
        weeklyGoals,
      });
    }

    // Align the range to full weeks so empty leading/trailing days appear
    const earliest = new Date(
      Number(bounds.from.slice(0, 4)),
      Number(bounds.from.slice(5, 7)) - 1,
      Number(bounds.from.slice(8, 10)),
    );
    const rangeFrom = toLocalDateString(startOfWeekMonday(earliest));

    const result = listRunningActivities(rangeFrom, rangeTo);
    return NextResponse.json({
      from: rangeFrom,
      to: rangeTo,
      ...result,
      weeklyGoals,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load training log";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
