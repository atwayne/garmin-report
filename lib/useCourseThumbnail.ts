"use client";

import { useEffect, useState } from "react";

/** In-memory SVG markup keyed by activity id (survives remounts within the session) */
const thumbnailCache = new Map<number, string>();

/** In-flight fetches so concurrent callers share one network request per id */
const inflightThumbnails = new Map<number, Promise<string | null>>();

/**
 * Fetch one course thumbnail, deduping concurrent requests and caching hits.
 * Returns null when the endpoint fails or has no SVG.
 */
function fetchCourseThumbnail(activityId: number): Promise<string | null> {
  const cached = thumbnailCache.get(activityId);
  if (cached != null) return Promise.resolve(cached);

  const existing = inflightThumbnails.get(activityId);
  if (existing) return existing;

  const request = (async () => {
    try {
      const response = await fetch(`/api/activities/${activityId}/thumbnail`);
      if (!response.ok) return null;
      const markup = await response.text();
      thumbnailCache.set(activityId, markup);
      return markup;
    } catch {
      return null;
    } finally {
      inflightThumbnails.delete(activityId);
    }
  })();

  inflightThumbnails.set(activityId, request);
  return request;
}

/**
 * Warm the thumbnail cache for many activities with a concurrency cap.
 * Used by Share Report before PNG export so off-screen mosaic cells are present.
 */
export async function preloadCourseThumbnails(
  activityIds: number[],
  concurrency = 8,
): Promise<void> {
  // Deduplicate while preserving order for stable queue behavior
  const uniqueIds = [...new Set(activityIds)];
  if (uniqueIds.length === 0) return;

  const limit = Math.max(1, concurrency);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < uniqueIds.length) {
      const index = nextIndex;
      nextIndex += 1;
      const activityId = uniqueIds[index];
      if (activityId == null) continue;
      await fetchCourseThumbnail(activityId);
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, uniqueIds.length) },
    () => worker(),
  );
  await Promise.all(workers);
}

/**
 * Fetch the course-shape SVG for an activity and return the markup.
 * Pass null/undefined to skip the network request (e.g. until a cell is visible).
 * Returns null while loading or when the thumbnail is missing.
 */
export function useCourseThumbnail(
  activityId: number | null | undefined,
): string | null {
  const [svgMarkup, setSvgMarkup] = useState<string | null>(() =>
    activityId != null ? (thumbnailCache.get(activityId) ?? null) : null,
  );

  useEffect(() => {
    if (activityId == null) {
      setSvgMarkup(null);
      return;
    }

    // Synchronous cache hit avoids a loading flash on remount / force-load
    const cached = thumbnailCache.get(activityId);
    if (cached != null) {
      setSvgMarkup(cached);
      return;
    }

    let cancelled = false;

    void fetchCourseThumbnail(activityId).then((markup) => {
      if (!cancelled) setSvgMarkup(markup);
    });

    return () => {
      cancelled = true;
    };
  }, [activityId]);

  return svgMarkup;
}
