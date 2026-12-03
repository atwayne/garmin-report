"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { ActivityDetail } from "@/lib/activities";
import {
  formatCalories,
  formatDate,
  formatDistanceKm,
  formatDuration,
  formatElevation,
  formatHr,
  formatPace,
} from "@/lib/format";

/** Detail page wrapper with Suspense for useSearchParams */
export default function ActivityDetailPage() {
  return (
    <Suspense fallback={<p className="muted">Loading activity…</p>}>
      <ActivityDetailContent />
    </Suspense>
  );
}

/** Loads and renders a single running activity with splits */
function ActivityDetailContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Preserve list filters when returning home
  const backHref = useMemo(() => {
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (from && to) {
      return `/?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    }
    return "/";
  }, [searchParams]);

  useEffect(() => {
    const id = params.id;
    if (!id) return;

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`/api/activities/${id}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load activity");
        }

        if (!cancelled) {
          setActivity(data as ActivityDetail);
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : "Failed to load activity";
          setError(message);
          setActivity(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  if (loading) {
    return <p className="muted">Loading activity…</p>;
  }

  if (error) {
    return (
      <main>
        <Link className="back-link" href={backHref}>
          ← Back to list
        </Link>
        <p className="error">{error}</p>
      </main>
    );
  }

  if (!activity) {
    return (
      <main>
        <Link className="back-link" href={backHref}>
          ← Back to list
        </Link>
        <p className="muted">Activity not found.</p>
      </main>
    );
  }

  const metrics = [
    { label: "Distance", value: formatDistanceKm(activity.distanceM) },
    { label: "Duration", value: formatDuration(activity.durationS) },
    { label: "Avg pace", value: formatPace(activity.averagePaceSPerKm) },
    { label: "Avg HR", value: formatHr(activity.averageHr) },
    { label: "Max HR", value: formatHr(activity.maxHr) },
    { label: "Calories", value: formatCalories(activity.calories) },
    { label: "Elevation", value: formatElevation(activity.elevationGainM) },
    {
      label: "Avg cadence",
      value:
        activity.averageRunningCadence != null
          ? `${Math.round(activity.averageRunningCadence)} spm`
          : "—",
    },
    {
      label: "VO2 max",
      value:
        activity.vo2MaxValue != null
          ? activity.vo2MaxValue.toFixed(1)
          : "—",
    },
    {
      label: "Training effect",
      value: activity.trainingEffectLabel ?? "—",
    },
    {
      label: "Steps",
      value: activity.steps != null ? String(activity.steps) : "—",
    },
    {
      label: "Location",
      value: activity.locationName ?? "—",
    },
  ];

  return (
    <main>
      <Link className="back-link" href={backHref}>
        ← Back to list
      </Link>

      <section className="panel">
        <h2 className="detail-title">
          {activity.activityName ?? "Untitled run"}
        </h2>
        <p className="detail-meta">
          {formatDate(activity.calendarDate)}
          {activity.activityTypeKey ? ` · ${activity.activityTypeKey}` : ""}
          {activity.startTimeLocal ? ` · ${activity.startTimeLocal}` : ""}
        </p>

        <div className="metrics-grid">
          {metrics.map((metric) => (
            <div key={metric.label} className="metric">
              <span className="metric__label">{metric.label}</span>
              <span className="metric__value">{metric.value}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h3 className="splits-title">Splits</h3>
        {activity.splits.length === 0 ? (
          <p className="muted">No splits recorded for this activity.</p>
        ) : (
          <div className="activity-list-wrap">
            <table className="splits-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Distance</th>
                  <th>Duration</th>
                  <th>Pace</th>
                  <th>Avg HR</th>
                  <th>Max HR</th>
                  <th>Cadence</th>
                  <th>Elev</th>
                </tr>
              </thead>
              <tbody>
                {activity.splits.map((split) => {
                  // Derive pace from distance + duration when possible
                  const pace =
                    split.distanceM &&
                    split.distanceM > 0 &&
                    split.durationS != null
                      ? split.durationS / (split.distanceM / 1000)
                      : null;

                  return (
                    <tr key={split.splitIndex}>
                      <td>{split.splitIndex + 1}</td>
                      <td>{formatDistanceKm(split.distanceM)}</td>
                      <td>{formatDuration(split.durationS)}</td>
                      <td>{formatPace(pace)}</td>
                      <td>{formatHr(split.averageHr)}</td>
                      <td>{formatHr(split.maxHr)}</td>
                      <td>
                        {split.averageCadence != null
                          ? Math.round(split.averageCadence)
                          : "—"}
                      </td>
                      <td>{formatElevation(split.elevationGainM)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
