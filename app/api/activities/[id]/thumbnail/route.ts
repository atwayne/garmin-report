import { promises as fs } from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getRunningActivityFitThumbnailPath } from "@/lib/activities";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * GET /api/activities/[id]/thumbnail
 * Serves the course-shape SVG: DB filename + GARMIN_FIT_THUMBNAILS_DIR.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const activityId = Number(id);

  if (!Number.isFinite(activityId) || activityId <= 0) {
    return NextResponse.json({ error: "Invalid activity id" }, { status: 400 });
  }

  try {
    const thumbnailPath = getRunningActivityFitThumbnailPath(activityId);
    if (!thumbnailPath) {
      return NextResponse.json(
        { error: "Thumbnail not found" },
        { status: 404 },
      );
    }

    // Only serve SVG files recorded in SQLite; reject unexpected extensions
    const resolvedPath = path.resolve(thumbnailPath);
    if (path.extname(resolvedPath).toLowerCase() !== ".svg") {
      return NextResponse.json(
        { error: "Thumbnail not available" },
        { status: 404 },
      );
    }

    const svg = await fs.readFile(resolvedPath, "utf8");
    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        // Thumbnails are regenerated under the same path; allow short browser cache
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    // Missing file on disk still surfaces as not found for the UI
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : null;
    if (code === "ENOENT") {
      return NextResponse.json(
        { error: "Thumbnail not found" },
        { status: 404 },
      );
    }
    const message =
      error instanceof Error ? error.message : "Failed to load thumbnail";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
