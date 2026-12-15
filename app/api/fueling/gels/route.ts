import { NextRequest, NextResponse } from "next/server";
import { createFuelGel, listFuelGels } from "@/lib/fuelingDb";
import {
  isFuelGelInputReady,
  type FuelGelInput,
} from "@/lib/fuelingTypes";

/** Coerce a JSON body into a FuelGelInput with safe defaults */
function parseGelInput(body: Record<string, unknown>): FuelGelInput {
  return {
    name: typeof body.name === "string" ? body.name : "",
    carbsG:
      typeof body.carbsG === "number" && Number.isFinite(body.carbsG)
        ? body.carbsG
        : Number.NaN,
    caffeineMg:
      typeof body.caffeineMg === "number" && Number.isFinite(body.caffeineMg)
        ? body.caffeineMg
        : Number.NaN,
  };
}

/**
 * GET /api/fueling/gels
 * Lists saved gel definitions for the Fueling module and workout logs.
 */
export async function GET() {
  try {
    const gels = listFuelGels();
    return NextResponse.json({ gels });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load gels";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/fueling/gels
 * Creates a gel with name, carbohydrate grams per serving, and caffeine mg.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const input = parseGelInput(body);

    if (!isFuelGelInputReady(input)) {
      return NextResponse.json(
        {
          error:
            "Gel needs a name, carbohydrate grams per serving (≥ 0), and caffeine milligrams per serving (≥ 0)",
        },
        { status: 400 },
      );
    }

    const gel = createFuelGel(input);
    return NextResponse.json({ gel }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create gel";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
