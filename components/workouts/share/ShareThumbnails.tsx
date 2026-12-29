"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ActivitySummary } from "@/lib/activities";
import { getCourseThumbnailCategory } from "@/lib/courseThumbnail";
import { formatDistanceKm } from "@/lib/format";
import {
  groupShareThumbsByMonth,
  orderShareThumbActivities,
  shareThumbColumnCount,
  shouldGroupShareThumbsByMonth,
} from "@/lib/shareThumbnails";
import { useCourseThumbnail } from "@/lib/useCourseThumbnail";

/**
 * Compact course SVG for one mosaic cell.
 * Fetches only after the cell intersects the viewport (or forceLoad for export).
 */
function ShareThumbCellImage({
  activityId,
  forceLoad,
}: {
  activityId: number;
  /** When true, skip visibility gating so PNG export includes every cell */
  forceLoad: boolean;
}) {
  const cellRef = useRef<HTMLDivElement>(null);
  // Stay loaded once seen so scrolling away does not drop inlined markup
  const [seen, setSeen] = useState(false);
  // Export bypasses visibility gating so every cell is in the captured DOM
  const shouldLoad = forceLoad || seen;

  useEffect(() => {
    if (shouldLoad) return;

    const node = cellRef.current;
    if (!node) return;

    // Tall year cards stay off-screen in the scrollable overlay; load near the edge
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { rootMargin: "160px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldLoad]);

  // Pass null until visible so useCourseThumbnail does not stampede the API
  const svgMarkup = useCourseThumbnail(shouldLoad ? activityId : null);

  return (
    <div
      ref={cellRef}
      className="share-card__thumb-svg"
      // Trusted SVG generated locally by garmin-data from FIT GPS points.
      // Inlined so CSS can recolor and thicken the course stroke.
      {...(svgMarkup
        ? { dangerouslySetInnerHTML: { __html: svgMarkup } }
        : {})}
    />
  );
}

/** One mosaic cell with category stroke + shared background (issue #12) */
function ShareThumbCell({
  activity,
  forceLoad,
}: {
  activity: ActivitySummary;
  forceLoad: boolean;
}) {
  const category = getCourseThumbnailCategory(activity);
  const label = [
    activity.activityName?.trim() || "Run",
    formatDistanceKm(activity.distanceM),
  ].join(" · ");

  return (
    <div
      className={`share-card__thumb-cell share-card__thumb-cell--${category}`}
      title={label}
      aria-label={label}
    >
      {activity.hasFitThumbnail ? (
        <ShareThumbCellImage
          activityId={activity.activityId}
          forceLoad={forceLoad}
        />
      ) : null}
    </div>
  );
}

/** Square grid of course thumbnails at a fixed column count */
function ShareThumbGrid({
  activities,
  columns,
  forceLoad,
}: {
  activities: ActivitySummary[];
  columns: number;
  forceLoad: boolean;
}) {
  return (
    <div
      className="share-card__thumbs-grid"
      role="list"
      style={{
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      }}
    >
      {activities.map((activity) => (
        <div key={activity.activityId} role="listitem">
          <ShareThumbCell activity={activity} forceLoad={forceLoad} />
        </div>
      ))}
    </div>
  );
}

/**
 * Phone-width course mosaic.
 * Long ranges (multiple months) split into labeled month sections so a year
 * of runs stays readable instead of stacking hundreds of tiny cells.
 */
export function ShareThumbnailCells({
  activities,
  forceLoad,
}: {
  activities: ActivitySummary[];
  /** Eager-load every cell (PNG export path) */
  forceLoad: boolean;
}) {
  const grouped = useMemo(
    () => shouldGroupShareThumbsByMonth(activities),
    [activities],
  );
  const ordered = useMemo(
    () => orderShareThumbActivities(activities),
    [activities],
  );
  const monthGroups = useMemo(
    () => (grouped ? groupShareThumbsByMonth(activities) : []),
    [activities, grouped],
  );
  const columns = shareThumbColumnCount(ordered.length, grouped);

  if (ordered.length === 0) return null;

  return (
    <section className="share-card__thumbs" aria-label="Run course thumbnails">
      <div className="share-card__thumbs-header">
        <h3 className="share-card__thumbs-title">Courses</h3>
        <p className="share-card__thumbs-subtitle">
          {ordered.length} {ordered.length === 1 ? "run" : "runs"}
          {grouped ? " · grouped by month" : ""}
        </p>
      </div>

      {grouped ? (
        <div className="share-card__thumb-months">
          {monthGroups.map((group) => (
            <section
              key={group.key}
              className="share-card__thumb-month"
              aria-label={`${group.label} courses`}
            >
              <header className="share-card__thumb-month-header">
                <h4 className="share-card__thumb-month-title">{group.label}</h4>
                <p className="share-card__thumb-month-meta">
                  {group.activities.length}{" "}
                  {group.activities.length === 1 ? "run" : "runs"}
                  {" · "}
                  {formatDistanceKm(group.totalDistanceM)}
                </p>
              </header>
              <ShareThumbGrid
                activities={group.activities}
                columns={columns}
                forceLoad={forceLoad}
              />
            </section>
          ))}
        </div>
      ) : (
        <ShareThumbGrid
          activities={ordered}
          columns={columns}
          forceLoad={forceLoad}
        />
      )}
    </section>
  );
}
