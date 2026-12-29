"use client";

import { useMemo, type RefObject } from "react";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import { formatDistanceKm, formatDuration } from "@/lib/format";
import { orderShareThumbActivities } from "@/lib/shareThumbnails";
import { useCourseThumbnail } from "@/lib/useCourseThumbnail";
import {
  yearlyMosaicColumnCount,
  yearlyReportYear,
  yearlyWeeklyDistanceM,
} from "@/lib/yearlyReport";

/** Inline one course SVG; yearly export force-loads every cell before capture */
function YearlyThumb({
  activity,
}: {
  activity: ActivitySummary;
}) {
  const svgMarkup = useCourseThumbnail(
    activity.hasFitThumbnail ? activity.activityId : null,
  );
  const label = activity.activityName?.trim() || "Run";

  return (
    <div className="yearly-report__thumb" title={label} aria-label={label}>
      <div
        className="yearly-report__thumb-svg"
        // Trusted SVG generated locally by garmin-data from FIT GPS points
        {...(svgMarkup
          ? { dangerouslySetInnerHTML: { __html: svgMarkup } }
          : {})}
      />
    </div>
  );
}

/**
 * iPhone-ratio yearly poster: title and compact stats on top, mosaic below.
 * The mosaic is the hero; summary type stays small so routes dominate.
 */
export function YearlyReportCard({
  activities,
  totals,
  from,
  to,
  cardRef,
}: {
  activities: ActivitySummary[];
  totals: ActivityTotals;
  from: string;
  to: string;
  cardRef: RefObject<HTMLElement | null>;
}) {
  const ordered = useMemo(
    () => orderShareThumbActivities(activities),
    [activities],
  );
  const columns = yearlyMosaicColumnCount(ordered.length);
  const year = yearlyReportYear(from);
  const weeklyM = yearlyWeeklyDistanceM(totals.totalDistanceM, from, to);

  return (
    <article
      ref={cardRef}
      className="yearly-report"
      aria-label={`${year} yearly running report`}
    >
      <header className="yearly-report__header">
        <div className="yearly-report__title">
          <p className="yearly-report__kicker">Running</p>
          <h2 className="yearly-report__year">{year}</h2>
        </div>
        {/* Compact year totals sit opposite the title so the mosaic can fill the rest */}
        <div className="yearly-report__stats">
          <p className="yearly-report__stat-label">Statistics</p>
          <p className="yearly-report__stat-line">
            {totals.count} {totals.count === 1 ? "run" : "runs"}
            {" · "}
            {formatDistanceKm(totals.totalDistanceM)}
          </p>
          <p className="yearly-report__stat-line">
            {formatDuration(totals.totalDurationS)}
            {" · "}
            {formatDistanceKm(weeklyM)} / week
          </p>
        </div>
      </header>

      <div
        className="yearly-report__mosaic"
        role="list"
        aria-label="Year course thumbnails"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {ordered.map((activity) => (
          <div key={activity.activityId} role="listitem">
            <YearlyThumb activity={activity} />
          </div>
        ))}
      </div>
    </article>
  );
}
