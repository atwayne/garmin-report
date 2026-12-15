"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { WorkoutFueling } from "@/components/workouts/WorkoutFueling";
import { MobileCoachAnalyse } from "@/components/mobile/MobileCoachAnalyse";
import type { ActivityDetail, ActivityLap } from "@/lib/activities";
import {
  getCourseThumbnailCategory,
  type CourseThumbnailCategory,
} from "@/lib/courseThumbnail";
import {
  formatCalories,
  formatDate,
  formatDistanceKm,
  formatDuration,
  formatElevation,
  formatHr,
  formatHrvMs,
  formatPace,
  formatPaceRange,
} from "@/lib/format";
import { HOME_MODULES } from "@/lib/homeModule";
import { DEFAULT_MOBILE_HOME_TAB } from "@/lib/mobileLayout";
import { isIntervalWorkIntensity } from "@/lib/workoutCompare";

/** Back-link label for the default mobile home tab (workouts projection) */
const MOBILE_HOME_BACK_LABEL = HOME_MODULES[DEFAULT_MOBILE_HOME_TAB].label;

/** Title-case FIT intensity labels for lap cards */
function formatLapIntensity(intensity: string | null | undefined): string {
  if (!intensity) return "—";
  return intensity.charAt(0).toUpperCase() + intensity.slice(1).toLowerCase();
}

/** Prefer stored FIT pace; fall back to distance/duration */
function getLapPace(lap: ActivityLap): number | null {
  if (lap.averagePaceSPerKm != null && lap.averagePaceSPerKm > 0) {
    return lap.averagePaceSPerKm;
  }
  if (lap.distanceM && lap.distanceM > 0 && lap.durationS != null) {
    return lap.durationS / (lap.distanceM / 1000);
  }
  return null;
}

/**
 * Loads the course-shape SVG and inlines it so theme tokens can color strokes.
 */
function MobileCourseThumbnail({
  activityId,
  category,
}: {
  activityId: number;
  category: CourseThumbnailCategory;
}) {
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);

  useEffect(() => {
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

  if (!svgMarkup) return null;

  return (
    <div
      className={`course-thumb course-thumb--${category} mobile-course-thumb`}
      role="img"
      aria-label="Course shape"
      // Trusted SVG generated locally by garmin-data from FIT GPS points
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}

type MobileActivityDetailProps = {
  activityId: string;
};

/** Phone layout for one running activity, laps, and coach analysis */
export function MobileActivityDetail({
  activityId,
}: MobileActivityDetailProps) {
  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activityId) return;

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`/api/activities/${activityId}`);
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
  }, [activityId]);

  const fastestLapIndex = useMemo(() => {
    if (!activity) return null;
    let bestIndex: number | null = null;
    let bestPace = Number.POSITIVE_INFINITY;
    for (const lap of activity.laps) {
      const pace = getLapPace(lap);
      if (pace != null && pace > 0 && pace < bestPace) {
        bestPace = pace;
        bestIndex = lap.lapIndex;
      }
    }
    return bestIndex;
  }, [activity]);

  // Interval work steps are the most useful comparison after a quality session
  const intervalSteps = useMemo(() => {
    const steps = activity?.workoutComparison?.steps ?? [];
    const work = steps.filter((step) => isIntervalWorkIntensity(step.intensity));
    return work.length > 0 ? work : steps;
  }, [activity]);

  if (loading) {
    return <p className="muted">Loading activity…</p>;
  }

  if (error) {
    return (
      <div>
        <Link className="mobile-back" href="/">
          ← {MOBILE_HOME_BACK_LABEL}
        </Link>
        <p className="error">{error}</p>
      </div>
    );
  }

  if (!activity) {
    return (
      <div>
        <Link className="mobile-back" href="/">
          ← {MOBILE_HOME_BACK_LABEL}
        </Link>
        <p className="muted">Activity not found.</p>
      </div>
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
      label: "Cadence",
      value:
        activity.averageRunningCadence != null
          ? `${Math.round(activity.averageRunningCadence)} spm`
          : "—",
    },
    {
      label: "Training effect",
      value: activity.trainingEffectLabel ?? "—",
    },
    {
      label: "Location",
      value: activity.locationName ?? "—",
    },
  ];

  return (
    <div className="mobile-detail">
      <Link className="mobile-back" href="/">
        ← {MOBILE_HOME_BACK_LABEL}
      </Link>

      <section className="mobile-card">
        <div className="mobile-detail__header">
          <div className="mobile-detail__heading">
            <h1 className="mobile-detail__title">
              {activity.activityName ?? "Untitled run"}
            </h1>
            <p className="mobile-detail__meta muted">
              {formatDate(activity.calendarDate)}
              {activity.activityTypeKey
                ? ` · ${activity.activityTypeKey}`
                : ""}
              {activity.startTimeLocal ? ` · ${activity.startTimeLocal}` : ""}
            </p>
            <div className="mobile-detail__chips">
              <span>HRV {formatHrvMs(activity.hrvMs)}</span>
              <span>Rest HR {formatHr(activity.restingHr)}</span>
              {activity.eventType === "race" ? <span>Race</span> : null}
            </div>
          </div>
          {activity.hasFitThumbnail ? (
            <MobileCourseThumbnail
              activityId={activity.activityId}
              category={getCourseThumbnailCategory(activity)}
            />
          ) : null}
        </div>

        <div className="mobile-metrics">
          {metrics.map((metric) => (
            <div key={metric.label} className="mobile-metrics__item">
              <span className="mobile-metrics__label">{metric.label}</span>
              <span className="mobile-metrics__value">{metric.value}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Same fueling editor as desktop so phone logs still reach coach analysis */}
      <WorkoutFueling
        activityId={activity.activityId}
        layout="mobile"
      />

      <MobileCoachAnalyse activityId={activity.activityId} />

      <section className="mobile-card">
        <h2 className="mobile-card__title">Laps</h2>
        {activity.laps.length === 0 ? (
          <p className="muted">No lap data for this activity yet.</p>
        ) : (
          <ul className="mobile-laps">
            {activity.laps.map((lap) => {
              const pace = getLapPace(lap);
              const isFastest = lap.lapIndex === fastestLapIndex;
              return (
                <li
                  key={lap.lapIndex}
                  className={
                    isFastest
                      ? "mobile-laps__item mobile-laps__item--fastest"
                      : "mobile-laps__item"
                  }
                >
                  <div className="mobile-laps__top">
                    <span className="mobile-laps__index">
                      Lap {lap.lapIndex + 1}
                    </span>
                    <span className="muted">
                      {formatLapIntensity(lap.intensity)}
                    </span>
                    {isFastest ? (
                      <span className="mobile-laps__fastest">Fastest</span>
                    ) : null}
                  </div>
                  <div className="mobile-laps__stats">
                    <span>{formatDistanceKm(lap.distanceM)}</span>
                    <span>{formatDuration(lap.durationS)}</span>
                    <span>{formatPace(pace)}</span>
                    <span>{formatHr(lap.averageHr)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {activity.workoutComparison ? (
        <section className="mobile-card">
          <h2 className="mobile-card__title">
            {activity.workoutComparison.workoutName
              ? `Plan vs actual · ${activity.workoutComparison.workoutName}`
              : "Plan vs actual"}
          </h2>
          {intervalSteps.length === 0 ? (
            <p className="muted">No matched plan steps to compare.</p>
          ) : (
            <ul className="mobile-compare">
              {intervalSteps.map((step, index) => {
                const typeLabel = step.name?.trim()
                  ? step.name
                  : formatLapIntensity(step.intensity);
                const paceClass =
                  step.paceInTarget == null
                    ? undefined
                    : step.paceInTarget
                      ? "mobile-compare__pace--in"
                      : "mobile-compare__pace--out";
                return (
                  <li
                    key={`${step.stepIndex}-${step.executionIndex}`}
                    className="mobile-compare__item"
                  >
                    <div className="mobile-compare__top">
                      <span>
                        {index + 1}. {typeLabel}
                      </span>
                    </div>
                    <div className="mobile-compare__stats">
                      <span>
                        Plan {formatDistanceKm(step.plannedDistanceM)} ·{" "}
                        {formatPaceRange(
                          step.plannedPaceSPerKmLow,
                          step.plannedPaceSPerKmHigh,
                        )}
                      </span>
                      <span className={paceClass}>
                        Actual {formatDistanceKm(step.actualDistanceM)} ·{" "}
                        {formatPace(step.actualPaceSPerKm)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
