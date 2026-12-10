import { NextResponse } from "next/server";
import {
  getRunningActivityDateBounds,
  listRunningActivities,
} from "@/lib/activities";
import {
  endOfWeekSunday,
  startOfWeekMonday,
} from "@/lib/trainingLog";
import { toLocalDateString } from "@/lib/format";

/**
 * GET /api/training-log
 * Returns every running activity from the earliest recorded Monday
 * through the end of the current Mon–Sun week (for the weekly calendar).
 */
export async function GET() {
  try {
    const bounds = getRunningActivityDateBounds();
    const now = new Date();
    const rangeTo = toLocalDateString(endOfWeekSunday(now));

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
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load training log";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
