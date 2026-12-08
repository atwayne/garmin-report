import { NextRequest, NextResponse } from "next/server";
import { savePlanPreferences } from "@/lib/planDb";
import {
  isPlanPreferencesReady,
  isWeekday,
  resolveAgentInstruction,
  type PlanPreferences,
  type Weekday,
} from "@/lib/planTypes";

/**
 * PUT /api/plan/preferences
 * Saves training-day / long-run / weekly-mileage / agent-instruction preferences.
 */
export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<PlanPreferences>;

    const trainingDays = Array.isArray(body.trainingDays)
      ? body.trainingDays.filter(
          (day): day is Weekday => typeof day === "string" && isWeekday(day),
        )
      : [];

    const longRunDay =
      typeof body.longRunDay === "string" && isWeekday(body.longRunDay)
        ? body.longRunDay
        : null;

    const weeklyMileageMinKm =
      typeof body.weeklyMileageMinKm === "number" &&
      Number.isFinite(body.weeklyMileageMinKm)
        ? body.weeklyMileageMinKm
        : null;
    const weeklyMileageMaxKm =
      typeof body.weeklyMileageMaxKm === "number" &&
      Number.isFinite(body.weeklyMileageMaxKm)
        ? body.weeklyMileageMaxKm
        : null;

    // Blank instruction falls back to the built-in default principles
    const agentInstruction = resolveAgentInstruction(
      typeof body.agentInstruction === "string" ? body.agentInstruction : "",
    );

    const preferences: PlanPreferences = {
      trainingDays,
      longRunDay,
      weeklyMileageMinKm,
      weeklyMileageMaxKm,
      agentInstruction,
    };

    if (!isPlanPreferencesReady(preferences)) {
      return NextResponse.json(
        {
          error:
            "Pick training days, a long-run day on a training day, and a valid weekly mileage range",
        },
        { status: 400 },
      );
    }

    const saved = savePlanPreferences(preferences);
    return NextResponse.json(saved);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to save plan preferences";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
