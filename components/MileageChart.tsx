"use client";

import { useMemo } from "react";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import {
  formatDistanceKm,
  formatDuration,
  formatHr,
  formatPace,
} from "@/lib/format";
import {
  grainLabel,
  groupMileageByRange,
  type MileageGroup,
} from "@/lib/mileageGroups";
import { TotalsSummary } from "./TotalsSummary";

type MileageChartProps = {
  activities: ActivitySummary[];
  from: string;
  to: string;
  totals: ActivityTotals | null;
  loading?: boolean;
  /** Zoom the report into the selected group's date range */
  onSelectGroup?: (range: { from: string; to: string }) => void;
};

/** CSS bar height percent for a distance relative to the max bar */
function barHeightPercent(distanceM: number, maxDistanceM: number): number {
  if (maxDistanceM <= 0 || distanceM <= 0) return 0;
  // Keep a visible stub for tiny values so zero-ish bars stay readable
  return Math.max(4, Math.round((distanceM / maxDistanceM) * 100));
}

/** One labeled vertical mileage bar that zooms into its period */
function MileageBar({
  group,
  maxDistanceM,
  onSelect,
}: {
  group: MileageGroup;
  maxDistanceM: number;
  onSelect?: (range: { from: string; to: string }) => void;
}) {
  const height = barHeightPercent(group.totalDistanceM, maxDistanceM);
  const title = `${group.label}: ${formatDistanceKm(group.totalDistanceM)}`;
  const rangeLabel = `${group.from} to ${group.to}`;

  return (
    <button
      type="button"
      className="mileage-chart__bar-col"
      title={`${title} — show ${rangeLabel}`}
      aria-label={`Show ${group.label}, ${rangeLabel}`}
      onClick={() => onSelect?.({ from: group.from, to: group.to })}
    >
      <div className="mileage-chart__bar-track">
        <div
          className={
            group.totalDistanceM > 0
              ? "mileage-chart__bar"
              : "mileage-chart__bar mileage-chart__bar--empty"
          }
          style={{ height: `${height}%` }}
        />
      </div>
      <span className="mileage-chart__bar-value">
        {group.totalDistanceM > 0
          ? formatDistanceKm(group.totalDistanceM)
          : "—"}
      </span>
      <span className="mileage-chart__bar-label">{group.label}</span>
    </button>
  );
}

/** Grouped mileage bars with an overall + per-group details summary underneath */
export function MileageChart({
  activities,
  from,
  to,
  totals,
  loading,
  onSelectGroup,
}: MileageChartProps) {
  const { grain, groups } = useMemo(
    () => groupMileageByRange(activities, from, to),
    [activities, from, to],
  );

  if (loading && activities.length === 0) {
    return <p className="muted">Loading chart…</p>;
  }

  // Keep multi-bucket charts (this week/month/year) even with zero runs so
  // upcoming empty periods still appear as placeholder bars.
  if (!loading && activities.length === 0 && groups.length <= 1) {
    return <p className="muted">No running activities in this date range.</p>;
  }

  const maxDistanceM = Math.max(...groups.map((group) => group.totalDistanceM), 0);

  return (
    <div className="mileage-chart">
      <div className="mileage-chart__header">
        <h2 className="mileage-chart__title">Mileage by {grainLabel(grain)}</h2>
        <p className="mileage-chart__subtitle">
          Total distance for each {grainLabel(grain)} in the selected range.
          Click a bar or row to zoom into that period.
        </p>
      </div>

      <div
        className="mileage-chart__bars"
        role="list"
        aria-label={`Bar chart of total mileage by ${grainLabel(grain)}`}
      >
        {groups.map((group) => (
          <MileageBar
            key={group.key}
            group={group}
            maxDistanceM={maxDistanceM}
            onSelect={onSelectGroup}
          />
        ))}
      </div>

      <section className="mileage-chart__summary" aria-label="Mileage summary">
        <h3 className="mileage-chart__summary-title">Summary details</h3>
        <TotalsSummary totals={totals} loading={loading} />

        <div className="mileage-chart__table-wrap">
          <table className="mileage-chart__table">
            <thead>
              <tr>
                <th>Period</th>
                <th>Runs</th>
                <th>Distance</th>
                <th>Duration</th>
                <th>Avg pace</th>
                <th>Avg HR</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr
                  key={group.key}
                  className="mileage-chart__row--interactive"
                  tabIndex={0}
                  role="link"
                  aria-label={`Show ${group.label}, ${group.from} to ${group.to}`}
                  title={`Show ${group.from} to ${group.to}`}
                  onClick={() =>
                    onSelectGroup?.({ from: group.from, to: group.to })
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelectGroup?.({ from: group.from, to: group.to });
                    }
                  }}
                >
                  <td>{group.label}</td>
                  <td>{group.count}</td>
                  <td>{formatDistanceKm(group.totalDistanceM)}</td>
                  <td>{formatDuration(group.totalDurationS)}</td>
                  <td>{formatPace(group.avgPaceSPerKm)}</td>
                  <td>{formatHr(group.avgHr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
