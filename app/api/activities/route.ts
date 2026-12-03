import { NextRequest, NextResponse } from "next/server";
import {
  isValidDateParam,
  listRunningActivities,
} from "@/lib/activities";
import { getQuickRange } from "@/lib/format";

/**
 * GET /api/activities?from=YYYY-MM-DD&to=YYYY-MM-DD
 * Returns running activities and totals for the inclusive date range.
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
    const result = listRunningActivities(rangeFrom, rangeTo);
    return NextResponse.json({
      from: rangeFrom,
      to: rangeTo,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load activities";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
