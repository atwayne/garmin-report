"use client";

import Link from "next/link";
import { useMemo } from "react";
import { WorkoutFueling } from "@/components/activity-detail/WorkoutFueling";
import { CourseThumbnail } from "@/components/workouts/CourseThumbnail";
import { MobileCoachAnalyse } from "@/components/mobile/MobileCoachAnalyse";
import { getCourseThumbnailCategory } from "@/lib/courseThumbnail";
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
import {
  findFastestLapIndex,
  formatLapIntensity,
  getLapPace,
} from "@/lib/laps";
import { DEFAULT_MOBILE_HOME_TAB } from "@/lib/mobileLayout";
import { useActivityDetail } from "@/lib/useActivityDetail";
import { isIntervalWorkIntensity } from "@/lib/workoutCompare";

/** Back-link label for the default mobile home tab (workouts projection) */
const MOBILE_HOME_BACK_LABEL = HOME_MODULES[DEFAULT_MOBILE_HOME_TAB].label;

type MobileActivityDetailProps = {
  activityId: string;
};

/** Phone layout for one running activity, laps, and coach analysis */
export function MobileActivityDetail({
  activityId,
}: MobileActivityDetailProps) {
  const { activity, loading, error } = useActivityDetail(activityId);

  const fastestLapIndex = useMemo(() => {
    if (!activity) return null;
    return findFastestLapIndex(activity.laps);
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
            <CourseThumbnail
              activityId={activity.activityId}
              category={getCourseThumbnailCategory(activity)}
              className="mobile-course-thumb"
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
