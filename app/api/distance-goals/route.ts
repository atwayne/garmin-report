import { NextRequest, NextResponse } from "next/server";
import { getRunningDistanceForRange } from "@/lib/activities";
import {
  getDistanceGoalTarget,
  upsertDistanceGoal,
} from "@/lib/distanceGoalDb";
import {
  isDistanceGoalPeriodEditable,
  resolveDistanceGoalPeriod,
} from "@/lib/distanceGoalPeriods";
import {
  isDistanceGoalKind,
  type DistanceGoalProgress,
} from "@/lib/distanceGoalTypes";
import { toLocalDateString } from "@/lib/format";

/** Build the progress payload for one period from DB + Garmin totals */
function buildProgress(
  kind: "week" | "month",
  start: string,
  end: string,
  today: string,
): DistanceGoalProgress {
  return {
    kind,
    start,
    end,
    targetDistanceM: getDistanceGoalTarget(kind, start),
    actualDistanceM: getRunningDistanceForRange(start, end),
    editable: isDistanceGoalPeriodEditable(end, today),
  };
}

/**
 * GET /api/distance-goals?kind=week|month&start=YYYY-MM-DD
 * Returns target + actual distance for one calendar week or month.
 * Omitting start selects the server's current period of that kind.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const kindRaw = searchParams.get("kind")?.trim() ?? "";
    const startRaw = searchParams.get("start")?.trim() ?? null;

    if (!isDistanceGoalKind(kindRaw)) {
      return NextResponse.json(
        { error: "Query param kind must be week or month" },
        { status: 400 },
      );
    }

    const now = new Date();
    const today = toLocalDateString(now);
    const period = resolveDistanceGoalPeriod(kindRaw, startRaw, now);
    if (!period) {
      return NextResponse.json(
        { error: "start must be a real YYYY-MM-DD date" },
        { status: 400 },
      );
    }

    // When start is supplied it must be the canonical Monday / month 1st
    if (startRaw && startRaw !== period.start) {
      return NextResponse.json(
        {
          error:
            kindRaw === "week"
              ? "start must be the Monday of the target week"
              : "start must be the first day of the target month",
        },
        { status: 400 },
      );
    }

    const goal = buildProgress(period.kind, period.start, period.end, today);
    return NextResponse.json({ goal, today });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load distance goal";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PUT /api/distance-goals
 * Body: { kind, start, targetDistanceM }
 * Creates or updates a goal for the current or a future period only.
 */
export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const kindRaw = typeof body.kind === "string" ? body.kind.trim() : "";
    const startRaw = typeof body.start === "string" ? body.start.trim() : "";
    const targetDistanceM =
      typeof body.targetDistanceM === "number" ? body.targetDistanceM : NaN;

    if (!isDistanceGoalKind(kindRaw)) {
      return NextResponse.json(
        { error: "kind must be week or month" },
        { status: 400 },
      );
    }

    if (!Number.isFinite(targetDistanceM) || targetDistanceM <= 0) {
      return NextResponse.json(
        { error: "targetDistanceM must be a positive number of meters" },
        { status: 400 },
      );
    }

    const now = new Date();
    const today = toLocalDateString(now);
    const period = resolveDistanceGoalPeriod(kindRaw, startRaw, now);
    if (!period || startRaw !== period.start) {
      return NextResponse.json(
        {
          error:
            kindRaw === "week"
              ? "start must be the Monday of the target week"
              : "start must be the first day of the target month",
        },
        { status: 400 },
      );
    }

    // Past periods are read-only; lock when the period end is before today
    if (!isDistanceGoalPeriodEditable(period.end, today)) {
      return NextResponse.json(
        { error: "Cannot create or update goals for a period that has ended" },
        { status: 409 },
      );
    }

    upsertDistanceGoal(kindRaw, period.start, targetDistanceM);
    const goal = buildProgress(period.kind, period.start, period.end, today);
    return NextResponse.json({ goal, today });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save distance goal";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
