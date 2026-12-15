"use client";

import {
  formatDistanceKm,
  formatDuration,
  formatElevation,
  formatHr,
  formatPace,
} from "@/lib/format";
import {
  formatLapIntensity,
  getLapPace,
  type LapTypeFilterId,
} from "@/lib/laps";
import type { ActivityDetail } from "@/lib/activities";

type ActivityLapsPanelProps = {
  activity: ActivityDetail;
  lapTypeFilter: LapTypeFilterId;
  lapTypeOptions: string[];
  filteredLaps: ActivityDetail["laps"];
  fastestLapIndex: number | null;
  onLapTypeFilterChange: (next: LapTypeFilterId) => void;
};

/** Lap table with optional intensity filter chips */
export function ActivityLapsPanel({
  activity,
  lapTypeFilter,
  lapTypeOptions,
  filteredLaps,
  fastestLapIndex,
  onLapTypeFilterChange,
}: ActivityLapsPanelProps) {
  return (
    <section className="panel">
      <div className="splits-header">
        <h3 className="splits-title">Laps</h3>
        {lapTypeOptions.length > 1 ? (
          <div
            className="splits-filters"
            role="group"
            aria-label="Filter laps by type"
          >
            <button
              type="button"
              className={lapTypeFilter === "all" ? "btn btn--active" : "btn"}
              aria-pressed={lapTypeFilter === "all"}
              onClick={() => onLapTypeFilterChange("all")}
            >
              All
            </button>
            {lapTypeOptions.map((intensity) => {
              const selected = intensity === lapTypeFilter;
              return (
                <button
                  key={intensity}
                  type="button"
                  className={selected ? "btn btn--active" : "btn"}
                  aria-pressed={selected}
                  onClick={() => onLapTypeFilterChange(intensity)}
                >
                  {formatLapIntensity(intensity)}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
      {activity.laps.length === 0 ? (
        <p className="muted">No lap data for this activity yet.</p>
      ) : filteredLaps.length === 0 ? (
        <p className="muted">No laps match this type filter.</p>
      ) : (
        <div className="activity-list-wrap">
          <table className="splits-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Type</th>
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
              {filteredLaps.map((lap) => {
                const pace = getLapPace(lap);
                const isFastest = lap.lapIndex === fastestLapIndex;

                return (
                  <tr
                    key={lap.lapIndex}
                    className={
                      isFastest ? "splits-table__row--fastest" : undefined
                    }
                  >
                    <td>{lap.lapIndex + 1}</td>
                    <td>{formatLapIntensity(lap.intensity)}</td>
                    <td>{formatDistanceKm(lap.distanceM)}</td>
                    <td>{formatDuration(lap.durationS)}</td>
                    <td>
                      {formatPace(pace)}
                      {isFastest ? (
                        <span className="splits-table__fastest-badge">
                          {" "}
                          fastest
                        </span>
                      ) : null}
                    </td>
                    <td>{formatHr(lap.averageHr)}</td>
                    <td>{formatHr(lap.maxHr)}</td>
                    <td>
                      {lap.averageCadence != null
                        ? Math.round(lap.averageCadence)
                        : "—"}
                    </td>
                    <td>{formatElevation(lap.elevationGainM)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
