import { NextRequest, NextResponse } from "next/server";
import { deleteFuelGel, getFuelGel, updateFuelGel } from "@/lib/fuelingDb";
import {
  isFuelGelInputReady,
  type FuelGelInput,
} from "@/lib/fuelingTypes";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Parse the path id into a positive integer gel id */
function parseGelId(raw: string): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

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
 * GET /api/fueling/gels/[id]
 * Returns one gel definition, or 404 when missing.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const gelId = parseGelId(rawId);
    if (gelId == null) {
      return NextResponse.json({ error: "Invalid gel id" }, { status: 400 });
    }

    const gel = getFuelGel(gelId);
    if (!gel) {
      return NextResponse.json({ error: "Gel not found" }, { status: 404 });
    }

    return NextResponse.json({ gel });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load gel";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PUT /api/fueling/gels/[id]
 * Updates a gel definition (name, carbs g / serving, caffeine mg / serving).
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const gelId = parseGelId(rawId);
    if (gelId == null) {
      return NextResponse.json({ error: "Invalid gel id" }, { status: 400 });
    }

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

    const gel = updateFuelGel(gelId, input);
    return NextResponse.json({ gel });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update gel";
    const status = message === "Gel not found" ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

/**
 * DELETE /api/fueling/gels/[id]
 * Deletes a gel unless workout fueling entries still reference it.
 */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const gelId = parseGelId(rawId);
    if (gelId == null) {
      return NextResponse.json({ error: "Invalid gel id" }, { status: 400 });
    }

    deleteFuelGel(gelId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete gel";
    const status =
      message === "Gel not found"
        ? 404
        : message.includes("logged on a workout")
          ? 409
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
