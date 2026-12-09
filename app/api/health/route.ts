import { NextRequest, NextResponse } from "next/server";
import { isValidDateParam } from "@/lib/activities";
import { getQuickRange } from "@/lib/format";
import { listHealthMetrics } from "@/lib/health";

/**
 * GET /api/health?from=&to=
 * Returns daily HRV, sleep, body battery, resting HR, and VO₂ max for the
 * inclusive date range.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const defaults = getQuickRange("month");

  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const fromDate = isValidDateParam(from) ? from : defaults.from;
  const toDate = isValidDateParam(to) ? to : defaults.to;

  // Guard against inverted ranges
  const rangeFrom = fromDate <= toDate ? fromDate : toDate;
  const rangeTo = fromDate <= toDate ? toDate : fromDate;

  try {
    const metrics = listHealthMetrics(rangeFrom, rangeTo);
    return NextResponse.json({
      from: rangeFrom,
      to: rangeTo,
      ...metrics,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load health metrics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
