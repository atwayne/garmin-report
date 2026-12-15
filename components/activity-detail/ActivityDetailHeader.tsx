"use client";

import { CourseThumbnail } from "@/components/workouts/CourseThumbnail";
import { WorkoutTags } from "@/components/activity-detail/WorkoutTags";
import type { ActivityDetail } from "@/lib/activities";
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
} from "@/lib/format";

type ActivityDetailHeaderProps = {
  activity: ActivityDetail;
};

/** Title, wellness chips, tags, thumbnail, and summary metrics grid */
export function ActivityDetailHeader({ activity }: ActivityDetailHeaderProps) {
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
        activity.vo2MaxValue != null ? activity.vo2MaxValue.toFixed(1) : "—",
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
    <section className="panel">
      <div className="detail-header">
        <div className="detail-header__text">
          <h2 className="detail-title">
            {activity.activityName ?? "Untitled run"}
          </h2>
          <p className="detail-meta">
            {formatDate(activity.calendarDate)}
            {activity.activityTypeKey ? ` · ${activity.activityTypeKey}` : ""}
            {activity.startTimeLocal ? ` · ${activity.startTimeLocal}` : ""}
          </p>
          {/* Small day-of wellness labels from the workout calendar date */}
          <div className="detail-wellness" aria-label="Day wellness">
            <span className="detail-wellness__label">
              HRV {formatHrvMs(activity.hrvMs)}
            </span>
            <span className="detail-wellness__label">
              Rest HR {formatHr(activity.restingHr)}
            </span>
          </div>
          {/* Athlete tags under wellness chips (issue #14) */}
          <WorkoutTags activityId={activity.activityId} />
        </div>
        {activity.hasFitThumbnail ? (
          <CourseThumbnail
            activityId={activity.activityId}
            category={getCourseThumbnailCategory(activity)}
          />
        ) : null}
      </div>

      <div className="metrics-grid">
        {metrics.map((metric) => (
          <div key={metric.label} className="metric">
            <span className="metric__label">{metric.label}</span>
            <span className="metric__value">{metric.value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
