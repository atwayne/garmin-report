"use client";

import { useEffect, useState } from "react";

/**
 * Fetch the course-shape SVG for an activity and return the markup.
 * Returns null while loading or when the thumbnail is missing.
 */
export function useCourseThumbnail(
  activityId: number | null | undefined,
): string | null {
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);

  useEffect(() => {
    if (activityId == null) {
      setSvgMarkup(null);
      return;
    }

    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(
          `/api/activities/${activityId}/thumbnail`,
        );
        if (!response.ok) {
          if (!cancelled) setSvgMarkup(null);
          return;
        }
        const markup = await response.text();
        if (!cancelled) setSvgMarkup(markup);
      } catch {
        if (!cancelled) setSvgMarkup(null);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [activityId]);

  return svgMarkup;
}
