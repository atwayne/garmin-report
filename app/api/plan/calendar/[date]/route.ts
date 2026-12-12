import { NextRequest, NextResponse } from "next/server";
import { toLocalDateString } from "@/lib/format";
import {
  buildIcalendar,
  planDayIcsFilename,
  planDayToIcalEvent,
} from "@/lib/icalendar";
import {
  getOrCreateCalendarUidNamespace,
  getPlanDay,
  listCompletedPlanDates,
} from "@/lib/planDb";
import { isPlanRestDay } from "@/lib/planOverview";

type RouteContext = {
  params: Promise<{ date: string }>;
};

/** Accept YYYY-MM-DD, optionally with a trailing .ics suffix */
function parsePlanDateParam(value: string): string | null {
  const trimmed = value.trim().replace(/\.ics$/i, "");
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

/** Whole-day distance between two YYYY-MM-DD dates, or null when either is invalid */
function calendarDayDistance(fromIso: string, toIso: string): number | null {
  const fromMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromIso);
  const toMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toIso);
  if (!fromMatch || !toMatch) return null;
  const fromMs = Date.UTC(
    Number(fromMatch[1]),
    Number(fromMatch[2]) - 1,
    Number(fromMatch[3]),
  );
  const toMs = Date.UTC(
    Number(toMatch[1]),
    Number(toMatch[2]) - 1,
    Number(toMatch[3]),
  );
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Prefer the client's local today when it is a real date near the server date,
 * so a phone timezone does not hide or expose the wrong plan day.
 */
function resolveToday(requested: string | null, serverToday: string): string {
  const candidate = requested?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return serverToday;
  const distance = calendarDayDistance(serverToday, candidate);
  if (distance == null || Math.abs(distance) > 1) return serverToday;
  return candidate;
}

/**
 * GET /api/plan/calendar/[date]
 * Serves one future plan workout as inline text/calendar so mobile browsers
 * can open the calendar import flow instead of saving an .ics file.
 * `date` may be YYYY-MM-DD or YYYY-MM-DD.ics. Optional `today=YYYY-MM-DD`
 * is the viewer's local calendar date.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const { date: rawDate } = await context.params;
  const date = parsePlanDateParam(rawDate ?? "");

  if (!date) {
    return NextResponse.json(
      { error: "Plan date must be YYYY-MM-DD" },
      { status: 400 },
    );
  }

  try {
    const day = getPlanDay(date);
    if (!day) {
      return NextResponse.json(
        { error: "Plan day not found" },
        { status: 404 },
      );
    }

    const today = resolveToday(
      request.nextUrl.searchParams.get("today"),
      toLocalDateString(new Date()),
    );
    const completedDates = listCompletedPlanDates(date, date);
    const icalEvent = planDayToIcalEvent(day, { today, completedDates });

    if (!icalEvent) {
      const reason =
        date < today
          ? "Past workouts are not exported to calendar"
          : isPlanRestDay(day)
            ? "Rest days are not exported to calendar"
            : completedDates.includes(date)
              ? "Completed workouts are not exported to calendar"
              : "This plan day cannot be exported";
      return NextResponse.json({ error: reason }, { status: 422 });
    }

    const namespace = getOrCreateCalendarUidNamespace();
    const ics = buildIcalendar([icalEvent], namespace);
    if (!ics) {
      return NextResponse.json(
        { error: "Failed to build calendar export" },
        { status: 500 },
      );
    }

    const filename = planDayIcsFilename(day);
    // inline lets iOS Safari present the event instead of forcing a file save
    return new NextResponse(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to export planned workout";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
