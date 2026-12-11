import { NextRequest, NextResponse } from "next/server";
import {
  getOrCreateCalendarUidNamespace,
  listCompletedPlanDates,
  listPlanDays,
} from "@/lib/planDb";

/** True when value looks like a calendar date YYYY-MM-DD */
function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * GET /api/plan/days?from=YYYY-MM-DD&to=YYYY-MM-DD
 * Returns durable per-date prescriptions in an inclusive range.
 * Survives rolling 7-day window advances for historical analysis.
 * Also returns linked completed dates and the calendar UID namespace
 * so clients can build stable iCalendar exports.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from")?.trim() ?? "";
    const to = searchParams.get("to")?.trim() ?? "";

    if (!isIsoDate(from) || !isIsoDate(to)) {
      return NextResponse.json(
        { error: "Query params from and to must be YYYY-MM-DD" },
        { status: 400 },
      );
    }

    if (from > to) {
      return NextResponse.json(
        { error: "from must be on or before to" },
        { status: 400 },
      );
    }

    const days = listPlanDays(from, to);
    const completedDates = listCompletedPlanDates(from, to);
    const calendarUidNamespace = getOrCreateCalendarUidNamespace();
    return NextResponse.json({
      from,
      to,
      days,
      completedDates,
      calendarUidNamespace,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to load historical plan days";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
