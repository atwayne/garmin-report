import { NextRequest, NextResponse } from "next/server";
import { getCoachMemory, softDeleteCoachMemory } from "@/lib/coachMemoryDb";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Parse the path id into a positive integer memory id */
function parseMemoryId(raw: string): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

/**
 * DELETE /api/coach/memories/[id]
 * Soft-deletes a memory as the athlete (`deletedBy`: user).
 */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id: rawId } = await context.params;
    const memoryId = parseMemoryId(rawId);
    if (memoryId == null) {
      return NextResponse.json({ error: "Invalid memory id" }, { status: 400 });
    }

    const existing = getCoachMemory(memoryId);
    if (!existing || existing.deleted) {
      return NextResponse.json({ error: "Memory not found" }, { status: 404 });
    }

    const deleted = softDeleteCoachMemory(memoryId, "user");
    return NextResponse.json({ memory: deleted });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete coach memory";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
