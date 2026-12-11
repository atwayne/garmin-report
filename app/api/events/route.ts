import { NextRequest, NextResponse } from "next/server";
import { createRaceEvent, listRaceEvents } from "@/lib/eventDb";
import {
  isEventGoalType,
  isRaceEventInputReady,
  type RaceEventInput,
} from "@/lib/eventTypes";
import { getOrCreateCalendarUidNamespace } from "@/lib/planDb";

/** Coerce a JSON body into a RaceEventInput with safe defaults */
function parseEventInput(body: Record<string, unknown>): RaceEventInput {
  const goalTypeRaw = typeof body.goalType === "string" ? body.goalType : "";
  const goalType = isEventGoalType(goalTypeRaw) ? goalTypeRaw : "finish";
  const targetTime =
    typeof body.targetTime === "string" ? body.targetTime.trim() : "";

  return {
    name: typeof body.name === "string" ? body.name : "",
    eventDate: typeof body.eventDate === "string" ? body.eventDate : "",
    distanceKm:
      typeof body.distanceKm === "number" && Number.isFinite(body.distanceKm)
        ? body.distanceKm
        : Number.NaN,
    goalType,
    targetTime: goalType === "time" ? targetTime : null,
  };
}

/**
 * GET /api/events
 * Lists all race events (soonest first), marking the plan target when linked.
 */
export async function GET() {
  try {
    const events = listRaceEvents();
    // Namespace is stable per plan DB so re-exported .ics UIDs stay unique
    const calendarUidNamespace = getOrCreateCalendarUidNamespace();
    return NextResponse.json({ events, calendarUidNamespace });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load events";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/events
 * Creates a new race event (date, name, distance, finish goal).
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const input = parseEventInput(body);

    if (!isRaceEventInputReady(input)) {
      return NextResponse.json(
        {
          error:
            "Event needs a name, YYYY-MM-DD date, positive distance, and a valid goal",
        },
        { status: 400 },
      );
    }

    const event = createRaceEvent(input);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create event";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
