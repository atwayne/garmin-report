"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import { distanceGoalPercent } from "@/lib/distanceGoalTypes";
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
  /** Monday YYYY-MM-DD → weekly goal target meters (only weeks with a goal) */
  weeklyGoals?: Record<string, number>;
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

/**
 * Compact circular progress ring for a week that has a distance goal.
 * Sized smaller than activity circles so it stays a secondary cue (#22).
 */
function WeekGoalProgressIndicator({
  actualDistanceM,
  targetDistanceM,
}: {
  actualDistanceM: number;
  targetDistanceM: number;
}) {
  const percent = distanceGoalPercent(actualDistanceM, targetDistanceM) ?? 0;
  const clamped = Math.min(100, Math.max(0, percent));
  const rounded = Math.round(clamped);
  // SVG ring geometry — larger than before so progress reads at a glance
  const size = 48;
  const stroke = 4.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const label = formatDistanceKm(targetDistanceM);

  return (
    <div
      className="training-log__week-goal"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={rounded}
      aria-label={`Weekly goal progress: ${rounded}% of ${label}`}
      title={`${rounded}% of ${label} goal`}
    >
      <svg
        className="training-log__week-goal-ring"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
      >
        <circle
          className="training-log__week-goal-track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
        />
        <circle
          className="training-log__week-goal-fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="training-log__week-goal-pct">{rounded}%</span>
    </div>
  );
}

/** One Mon–Sun week row with range label + distance total (+ optional goal ring) */
function TrainingLogWeekRow({ week }: { week: TrainingLogWeek }) {
  return (
    <div className="training-log__week">
      <div className="training-log__week-meta">
        <span className="training-log__week-range">{week.rangeLabel}</span>
        <span className="training-log__week-total">
          {formatDistanceKm(week.totalDistanceM)}
        </span>
        {/* Only weeks with a stored distance goal show the compact ring */}
        {week.goalTargetDistanceM != null ? (
          <WeekGoalProgressIndicator
            actualDistanceM={week.totalDistanceM}
            targetDistanceM={week.goalTargetDistanceM}
          />
        ) : null}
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
  /** Weekly goal targets keyed by Monday YYYY-MM-DD */
  const [weeklyGoals, setWeeklyGoals] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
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
      // Convert JSON object → Map for buildTrainingLogWeeks
      const goals = new Map<string, number>();
      if (data.weeklyGoals) {
        for (const [start, meters] of Object.entries(data.weeklyGoals)) {
          if (Number.isFinite(meters) && meters > 0) {
            goals.set(start, meters);
          }
        }
      }
      setWeeklyGoals(goals);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load training log";
      setError(message);
      setActivities([]);
      setWeeklyGoals(new Map());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLog();
  }, [loadLog]);

  const weeks = useMemo(
    () => buildTrainingLogWeeks(activities, new Date(), weeklyGoals),
    [activities, weeklyGoals],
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
