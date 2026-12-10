"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import { formatDistanceKm } from "@/lib/format";
import type { HomeModuleId } from "@/lib/homeModule";
import {
  TRAINING_LOG_LEGEND,
  buildTrainingLogWeeks,
  formatTrainingLogCircleDistance,
  getTrainingLogCircleKind,
  getTrainingLogCircleSizePx,
  type TrainingLogDay,
  type TrainingLogWeek,
} from "@/lib/trainingLog";

type TrainingLogResponse = {
  from: string;
  to: string;
  activities: ActivitySummary[];
  totals: ActivityTotals;
  error?: string;
};

type TrainingLogModuleProps = {
  /** Active home module — used to gate URL sync */
  homeModule: HomeModuleId;
};

/** Weekday headers above the seven day columns */
const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** One activity circle + title under it */
function TrainingLogActivityCircle({
  activity,
}: {
  activity: ActivitySummary;
}) {
  const kind = getTrainingLogCircleKind(activity);
  const sizePx = getTrainingLogCircleSizePx(activity.distanceM);
  const distanceLabel = formatTrainingLogCircleDistance(activity.distanceM);
  const title = activity.activityName?.trim() || "Untitled run";

  return (
    <Link
      className="training-log__activity"
      href={`/activities/${activity.activityId}`}
      title={`${title} · ${formatDistanceKm(activity.distanceM)}`}
    >
      <span
        className={`training-log__circle training-log__circle--${kind}`}
        style={{ width: sizePx, height: sizePx }}
      >
        {distanceLabel ? (
          <span className="training-log__circle-distance">{distanceLabel}</span>
        ) : null}
      </span>
      <span className="training-log__activity-title">{title}</span>
    </Link>
  );
}

/** One day cell: activities, Rest, or blank for future dates */
function TrainingLogDayCell({ day }: { day: TrainingLogDay }) {
  if (day.isFuture) {
    return <div className="training-log__day training-log__day--future" />;
  }

  if (day.activities.length === 0) {
    return (
      <div className="training-log__day training-log__day--rest">
        <span className="training-log__rest">Rest</span>
      </div>
    );
  }

  return (
    <div className="training-log__day">
      {day.activities.map((activity) => (
        <TrainingLogActivityCircle
          key={activity.activityId}
          activity={activity}
        />
      ))}
    </div>
  );
}

/** One Mon–Sun week row with range label + distance total */
function TrainingLogWeekRow({ week }: { week: TrainingLogWeek }) {
  return (
    <div className="training-log__week">
      <div className="training-log__week-meta">
        <span className="training-log__week-range">{week.rangeLabel}</span>
        <span className="training-log__week-total">
          {formatDistanceKm(week.totalDistanceM)}
        </span>
      </div>
      <div className="training-log__days">
        {week.days.map((day) => (
          <TrainingLogDayCell key={day.date} day={day} />
        ))}
      </div>
    </div>
  );
}

/**
 * Weekly calendar training log: Mon–Sun rows, newest week first.
 * Circles encode distance + training-effect category; races stay distinct.
 */
export function TrainingLogModule({ homeModule }: TrainingLogModuleProps) {
  const router = useRouter();
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Keep module=log in the address bar while this tab is active
  useEffect(() => {
    if (homeModule !== "log") return;
    const params = new URLSearchParams(window.location.search);
    params.set("module", "log");
    // Drop workout/health date filters so the Log URL stays clean
    params.delete("from");
    params.delete("to");
    params.delete("view");
    params.delete("race");
    params.delete("minKm");
    params.delete("maxKm");
    router.replace(`/?${params.toString()}`, { scroll: false });
  }, [homeModule, router]);

  const loadLog = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/training-log");
      const data = (await response.json()) as TrainingLogResponse;

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load training log");
      }

      setActivities(data.activities);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load training log";
      setError(message);
      setActivities([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLog();
  }, [loadLog]);

  const weeks = useMemo(
    () => buildTrainingLogWeeks(activities),
    [activities],
  );

  return (
    <div className="training-log-module">
      <section className="panel training-log__board">
        {/* Color key — Recharts line icon (stroke + hollow dot) + label, right-aligned */}
        <ul className="training-log__legend" aria-label="Training log color key">
          {TRAINING_LOG_LEGEND.map((item) => (
            <li
              key={item.kind}
              className={`training-log__legend-item training-log__legend-item--${item.kind}`}
            >
              <span className="training-log__legend-icon" aria-hidden="true" />
              <span className="training-log__legend-label">{item.label}</span>
            </li>
          ))}
        </ul>

        {error ? <p className="error">{error}</p> : null}
        {loading && activities.length === 0 ? (
          <p className="muted">Loading training log…</p>
        ) : (
          <div className="training-log">
            <div className="training-log__header" aria-hidden="true">
              <div className="training-log__week-meta training-log__week-meta--spacer" />
              <div className="training-log__days">
                {WEEKDAY_LABELS.map((label) => (
                  <div key={label} className="training-log__weekday">
                    {label}
                  </div>
                ))}
              </div>
            </div>

            <div className="training-log__weeks">
              {weeks.map((week) => (
                <TrainingLogWeekRow key={week.weekStart} week={week} />
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
