import { NextRequest, NextResponse } from "next/server";
import {
  isValidDateParam,
  listRunningActivities,
} from "@/lib/activities";
import { getQuickRange } from "@/lib/format";
import { listActivityIdsWithTagNames } from "@/lib/tagDb";
import { dedupeTagNames } from "@/lib/tagTypes";

/** Parse a non-negative km query param into meters; null when absent/invalid */
function parseDistanceKmParam(value: string | null): number | null {
  if (value == null || value.trim() === "") return null;
  const km = Number(value);
  if (!Number.isFinite(km) || km < 0) return null;
  return km * 1000;
}

/**
 * GET /api/activities?from=&to=&race=1&minKm=&maxKm=&tag=
 * Returns running activities and totals for the inclusive date range,
 * optionally filtered to races, a distance band (km), and/or tags.
 * Repeat `tag=` for multi-select (OR match across selected tags).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const defaults = getQuickRange("month");

  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const fromDate = isValidDateParam(from) ? from : defaults.from;
  const toDate = isValidDateParam(to) ? to : defaults.to;

  // Guard against inverted ranges
  const rangeFrom = fromDate <= toDate ? fromDate : toDate;
  const rangeTo = fromDate <= toDate ? toDate : fromDate;

  const raceOnly =
    searchParams.get("race") === "1" || searchParams.get("race") === "true";
  let minDistanceM = parseDistanceKmParam(searchParams.get("minKm"));
  let maxDistanceM = parseDistanceKmParam(searchParams.get("maxKm"));

  // Swap inverted distance bounds so the query still returns a sensible band
  if (
    minDistanceM != null &&
    maxDistanceM != null &&
    minDistanceM > maxDistanceM
  ) {
    const swap = minDistanceM;
    minDistanceM = maxDistanceM;
    maxDistanceM = swap;
  }

  // Repeated tag= query params; empty selection means no tag filter
  const selectedTags = dedupeTagNames(searchParams.getAll("tag"));

  try {
    const activityIds =
      selectedTags.length > 0
        ? listActivityIdsWithTagNames(selectedTags)
        : null;

    const result = listRunningActivities(rangeFrom, rangeTo, {
      raceOnly,
      minDistanceM,
      maxDistanceM,
      activityIds,
    });
    return NextResponse.json({
      from: rangeFrom,
      to: rangeTo,
      raceOnly,
      minKm: minDistanceM != null ? minDistanceM / 1000 : null,
      maxKm: maxDistanceM != null ? maxDistanceM / 1000 : null,
      tags: selectedTags,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load activities";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
