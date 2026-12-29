"use client";

import { useMemo, type RefObject } from "react";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import {
  formatDate,
  formatDistanceKm,
  formatDuration,
  formatPace,
} from "@/lib/format";
import {
  grainLabel,
  groupMileageByRange,
  type MileageGroup,
} from "@/lib/mileageGroups";
import { ShareThumbnailCells } from "@/components/workouts/share/ShareThumbnails";

/** CSS bar height percent for a distance relative to the max bar */
function barHeightPercent(distanceM: number, maxDistanceM: number): number {
  if (maxDistanceM <= 0 || distanceM <= 0) return 0;
  // Keep a visible stub for tiny values so zero-ish bars stay readable
  return Math.max(6, Math.round((distanceM / maxDistanceM) * 100));
}

/** Compact non-interactive mileage bars for the share card */
function ShareCardChart({ groups }: { groups: MileageGroup[] }) {
  const maxDistanceM = Math.max(
    ...groups.map((group) => group.totalDistanceM),
    0,
  );

  return (
    <div
      className="share-card__bars"
      role="img"
      aria-label="Mileage chart for the selected range"
    >
      {groups.map((group) => {
        const height = barHeightPercent(group.totalDistanceM, maxDistanceM);
        return (
          <div key={group.key} className="share-card__bar-col">
            <div className="share-card__bar-track">
              <div
                className={
                  group.totalDistanceM > 0
                    ? "share-card__bar"
                    : "share-card__bar share-card__bar--empty"
                }
                style={{ height: `${height}%` }}
              />
            </div>
            <span className="share-card__bar-label">{group.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Screenshot-friendly summary card sized to an iPhone portrait canvas */
export function ShareCard({
  activities,
  totals,
  from,
  to,
  rangeTitle,
  cardRef,
  forceLoadThumbs,
}: {
  activities: ActivitySummary[];
  totals: ActivityTotals;
  from: string;
  to: string;
  /** Friendly guessed title such as "This year" */
  rangeTitle: string;
  /** DOM node targeted by the PNG export */
  cardRef: RefObject<HTMLElement | null>;
  /** Eager-load mosaic SVGs before html-to-image capture */
  forceLoadThumbs: boolean;
}) {
  const { grain, groups } = useMemo(
    () => groupMileageByRange(activities, from, to),
    [activities, from, to],
  );

  const rangeDates = `${formatDate(from)} – ${formatDate(to)}`;
  const showDateSubtitle = rangeTitle !== rangeDates;

  const metrics = [
    { label: "Runs", value: String(totals.count) },
    { label: "Distance", value: formatDistanceKm(totals.totalDistanceM) },
    { label: "Duration", value: formatDuration(totals.totalDurationS) },
    { label: "Avg pace", value: formatPace(totals.avgPaceSPerKm) },
  ];

  return (
    <article
      ref={cardRef}
      className="share-card"
      aria-label="Shareable running summary"
    >
      <header className="share-card__header">
        <p className="share-card__brand">Garmin Running Report</p>
        <h2 className="share-card__range">{rangeTitle}</h2>
        {showDateSubtitle ? (
          <p className="share-card__range-dates">{rangeDates}</p>
        ) : null}
      </header>

      {/* Portrait stack: metrics, mileage chart, then the course mosaic */}
      <div className="share-card__body">
        <div className="share-card__metrics">
          {metrics.map((item) => (
            <div key={item.label} className="share-card__metric">
              <span className="share-card__metric-value">{item.value}</span>
              <span className="share-card__metric-label">{item.label}</span>
            </div>
          ))}
        </div>

        <section className="share-card__chart" aria-label="Mileage chart">
          <div className="share-card__chart-header">
            <h3 className="share-card__chart-title">
              Mileage by {grainLabel(grain)}
            </h3>
            <p className="share-card__chart-subtitle">
              {formatDistanceKm(totals.totalDistanceM)} across {totals.count}{" "}
              {totals.count === 1 ? "run" : "runs"}
            </p>
          </div>
          {groups.length > 0 ? <ShareCardChart groups={groups} /> : null}
        </section>

        <ShareThumbnailCells
          activities={activities}
          forceLoad={forceLoadThumbs}
        />
      </div>

      <footer className="share-card__footer">
        <span className="share-card__footer-mark">Running summary</span>
      </footer>
    </article>
  );
}
