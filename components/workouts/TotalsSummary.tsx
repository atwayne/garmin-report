"use client";

import type { ActivityTotals } from "@/lib/activities";
import {
  formatCalories,
  formatDistanceKm,
  formatDuration,
  formatElevation,
  formatHr,
  formatPace,
} from "@/lib/format";

type TotalsSummaryProps = {
  totals: ActivityTotals | null;
  loading?: boolean;
};

/** Aggregate running metrics for the selected date range */
export function TotalsSummary({ totals, loading }: TotalsSummaryProps) {
  if (loading && !totals) {
    return <div className="totals totals--loading">Loading totals…</div>;
  }

  if (!totals) {
    return null;
  }

  const items = [
    { label: "Runs", value: String(totals.count) },
    { label: "Distance", value: formatDistanceKm(totals.totalDistanceM) },
    { label: "Duration", value: formatDuration(totals.totalDurationS) },
    { label: "Avg pace", value: formatPace(totals.avgPaceSPerKm) },
    { label: "Avg HR", value: formatHr(totals.avgHr) },
    { label: "Calories", value: formatCalories(totals.totalCalories) },
    { label: "Elevation", value: formatElevation(totals.totalElevationGainM) },
  ];

  return (
    <section className="totals" aria-label="Running totals">
      {items.map((item) => (
        <div key={item.label} className="totals__item">
          <span className="totals__label">{item.label}</span>
          <span className="totals__value">{item.value}</span>
        </div>
      ))}
    </section>
  );
}
