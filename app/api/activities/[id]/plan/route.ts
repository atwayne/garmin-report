import { NextRequest, NextResponse } from "next/server";
import { getRunningActivity } from "@/lib/activities";
import {
  getActivityPlanDate,
  getPlanDay,
  isSelectablePlanDate,
  listSelectablePlanDays,
  setActivityPlanDate,
} from "@/lib/planDb";
import { localIsoDate } from "@/lib/planRefreshContext";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Shared id validation for plan-link routes */
function parseActivityId(id: string): number | null {
  const activityId = Number(id);
  if (!Number.isFinite(activityId) || activityId <= 0) return null;
  return activityId;
}

/**
 * GET /api/activities/[id]/plan
 * Returns the linked plan (if any), today's date, and selectable options
 * in the yesterday → today+3 window.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const activityId = parseActivityId(id);

  if (activityId == null) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }

  try {
    const activity = getRunningActivity(activityId);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }

    const today = localIsoDate();
    const plannedDate = getActivityPlanDate(activityId);
    // Live plan_days content when the linked date still exists
    const plan = plannedDate ? getPlanDay(plannedDate) : null;
    const options = listSelectablePlanDays(today);

    return NextResponse.json({
      today,
      plannedDate,
      plan,
      options,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to load workout plan link";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PUT /api/activities/[id]/plan
 * Saves or clears the activity → scheduled plan association.
 * Body: { plannedDate: string | null }. Null / "No plan" clears the link.
 * Non-null dates must be YYYY-MM-DD, within the supported window, and exist.
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const activityId = parseActivityId(id);

  if (activityId == null) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }

  try {
    const activity = getRunningActivity(activityId);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }

    const body = (await request.json()) as { plannedDate?: unknown };
    // Explicit null clears; missing / wrong type is a client error
    if (body.plannedDate !== null && typeof body.plannedDate !== "string") {
      return NextResponse.json(
        { error: "plannedDate must be a YYYY-MM-DD string or null" },
        { status: 400 },
      );
    }

    const today = localIsoDate();
    const plannedDate =
      typeof body.plannedDate === "string" ? body.plannedDate.trim() : null;

    if (plannedDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(plannedDate)) {
        return NextResponse.json(
          { error: "plannedDate must be YYYY-MM-DD" },
          { status: 400 },
        );
      }
      if (!isSelectablePlanDate(plannedDate, today)) {
        return NextResponse.json(
          {
            error:
              "plannedDate must fall within yesterday through the next three days",
          },
          { status: 400 },
        );
      }
      if (!getPlanDay(plannedDate)) {
        return NextResponse.json(
          { error: "No scheduled plan exists for that date" },
          { status: 400 },
        );
      }
    }

    const saved = setActivityPlanDate(activityId, plannedDate);
    const plan = saved.link
      ? getPlanDay(saved.link.plannedDate)
      : null;

    return NextResponse.json({
      today,
      plannedDate: saved.link?.plannedDate ?? null,
      plan,
      updatedAt: saved.updatedAt,
      options: listSelectablePlanDays(today),
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to save workout plan link";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
