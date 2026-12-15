"use client";

import Link from "next/link";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import type { ActivitySummary } from "@/lib/activities";
import {
  formatDate,
  formatDistanceKm,
  formatDuration,
  formatHr,
  formatPace,
} from "@/lib/format";

type ActivityListProps = {
  activities: ActivitySummary[];
  /** Query string to preserve when navigating to detail (e.g. ?from=&to=) */
  queryString?: string;
  loading?: boolean;
};

/** Clickable list of running activities for the selected range */
export function ActivityList({
  activities,
  queryString = "",
  loading,
}: ActivityListProps) {
  if (loading && activities.length === 0) {
    return <AsyncStatus loading loadingText="Loading activities…" />;
  }

  if (!loading && activities.length === 0) {
    return (
      <AsyncStatus
        empty
        emptyText="No running activities in this date range."
      />
    );
  }

  const suffix = queryString ? `?${queryString}` : "";

  return (
    <div className="activity-list-wrap">
      <table className="activity-list">
        <thead>
          <tr>
            <th>Date</th>
            <th>Name</th>
            <th>Distance</th>
            <th>Duration</th>
            <th>Avg pace</th>
            <th>Avg HR</th>
          </tr>
        </thead>
        <tbody>
          {activities.map((activity) => (
            <tr key={activity.activityId}>
              <td>
                <Link
                  className="activity-list__link"
                  href={`/activities/${activity.activityId}${suffix}`}
                >
                  {formatDate(activity.calendarDate)}
                </Link>
              </td>
              <td>
                <span className="activity-list__name">
                  <Link
                    className="activity-list__link"
                    href={`/activities/${activity.activityId}${suffix}`}
                  >
                    {activity.activityName ?? "Untitled run"}
                  </Link>
                  {/* Tag races so they stand out in the list */}
                  {activity.eventType === "race" ? (
                    <span className="activity-list__tag">Race</span>
                  ) : null}
                </span>
              </td>
              <td>{formatDistanceKm(activity.distanceM)}</td>
              <td>{formatDuration(activity.durationS)}</td>
              <td>{formatPace(activity.averagePaceSPerKm)}</td>
              <td>{formatHr(activity.averageHr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
