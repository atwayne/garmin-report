import { NextResponse } from "next/server";
import { listUsedTags } from "@/lib/tagDb";

/**
 * GET /api/tags
 * Returns distinct tags currently assigned to at least one workout.
 * Used to populate the workouts advanced-filter drawer.
 */
export async function GET() {
  try {
    const tags = listUsedTags();
    return NextResponse.json({ tags });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load tags";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
