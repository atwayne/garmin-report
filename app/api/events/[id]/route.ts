import { NextRequest, NextResponse } from "next/server";
import {
  deleteRaceEvent,
  getRaceEvent,
  updateRaceEvent,
} from "@/lib/eventDb";
import {
  isEventGoalType,
  isRaceEventInputReady,
  type RaceEventInput,
} from "@/lib/eventTypes";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Parse the path id into a positive integer event id */
function parseEventId(raw: string): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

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
 * GET /api/events/[id]
 * Returns one race event, or 404 when missing.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const eventId = parseEventId(rawId);
    if (eventId == null) {
      return NextResponse.json({ error: "Invalid event id" }, { status: 400 });
    }

    const event = getRaceEvent(eventId);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    return NextResponse.json({ event });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load event";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PUT /api/events/[id]
 * Updates an event. Plan-target events lock date and distance.
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const eventId = parseEventId(rawId);
    if (eventId == null) {
      return NextResponse.json({ error: "Invalid event id" }, { status: 400 });
    }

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

    const event = updateRaceEvent(eventId, input);
    return NextResponse.json({ event });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update event";
    const status =
      message === "Event not found"
        ? 404
        : message.includes("plan target")
          ? 409
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

/**
 * DELETE /api/events/[id]
 * Deletes an event unless it is the training plan's target race.
 */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const eventId = parseEventId(rawId);
    if (eventId == null) {
      return NextResponse.json({ error: "Invalid event id" }, { status: 400 });
    }

    deleteRaceEvent(eventId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete event";
    const status =
      message === "Event not found"
        ? 404
        : message.includes("plan target")
          ? 409
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
