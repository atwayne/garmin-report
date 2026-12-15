"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import {
  formatDate,
  formatDistanceKm,
  formatDuration,
  formatHr,
  formatPace,
  getQuickRange,
} from "@/lib/format";
import {
  MOBILE_RANGE_PRESET,
  MOBILE_RANGE_PRESET_OPTIONS,
  type MobileRangePresetId,
} from "@/lib/mobileLayout";
import { formatTrainingEffectListLabel } from "@/lib/trainingLog";

type ActivitiesResponse = {
  activities: ActivitySummary[];
  totals: ActivityTotals;
  error?: string;
};

/** Card list of recent runs for the post-run phone check */
export function MobileActivities() {
  const [preset, setPreset] = useState<MobileRangePresetId>(
    MOBILE_RANGE_PRESET.month,
  );
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [totals, setTotals] = useState<ActivityTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadActivities = useCallback(async (rangePreset: MobileRangePresetId) => {
    const range = getQuickRange(rangePreset);

    try {
      const params = new URLSearchParams({
        from: range.from,
        to: range.to,
      });
      const response = await fetch(`/api/activities?${params.toString()}`);
      const data = (await response.json()) as ActivitiesResponse;

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load activities");
      }

      setActivities(data.activities);
      setTotals(data.totals);
      setError(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load activities";
      setError(message);
      setActivities([]);
      setTotals(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      await loadActivities(preset);
      if (cancelled) return;
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [preset, loadActivities]);

  /** Switch range and show loading until the next fetch settles */
  function handlePresetChange(next: MobileRangePresetId) {
    setPreset(next);
    setLoading(true);
    setError(null);
  }

  return (
    <div className="mobile-activities">
      <div className="mobile-range" role="group" aria-label="Date range">
        {MOBILE_RANGE_PRESET_OPTIONS.map((option) => {
          const selected = option.id === preset;
          return (
            <button
              key={option.id}
              type="button"
              className={
                selected
                  ? "mobile-range__chip mobile-range__chip--active"
                  : "mobile-range__chip"
              }
              aria-pressed={selected}
              onClick={() => handlePresetChange(option.id)}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {totals ? (
        <div className="mobile-totals" aria-label="Range totals">
          <div className="mobile-totals__item">
            <span className="mobile-totals__label">Runs</span>
            <span className="mobile-totals__value">{totals.count}</span>
          </div>
          <div className="mobile-totals__item">
            <span className="mobile-totals__label">Distance</span>
            <span className="mobile-totals__value">
              {formatDistanceKm(totals.totalDistanceM)}
            </span>
          </div>
          <div className="mobile-totals__item">
            <span className="mobile-totals__label">Avg pace</span>
            <span className="mobile-totals__value">
              {formatPace(totals.avgPaceSPerKm)}
            </span>
          </div>
        </div>
      ) : null}

      <AsyncStatus
        loading={loading && activities.length === 0}
        error={error}
        empty={!loading && activities.length === 0 && !error}
        loadingText="Loading activities…"
        emptyText="No running activities in this date range."
      />
      <ul className="mobile-activity-list">
        {activities.map((activity) => {
          // Badge text matches stored effect names such as aerobic_base
          const effectLabel = formatTrainingEffectListLabel(
            activity.trainingEffectLabel,
          );
          return (
            <li key={activity.activityId}>
              <Link
                className="mobile-activity-card"
                href={`/activities/${activity.activityId}`}
              >
                <div className="mobile-activity-card__top">
                  <span className="mobile-activity-card__date">
                    {formatDate(activity.calendarDate)}
                  </span>
                  <span className="mobile-activity-card__tags">
                    {activity.eventType === "race" ? (
                      <span className="mobile-activity-card__race">Race</span>
                    ) : null}
                    {/* Workout effect uses the same badge treatment as Race */}
                    {effectLabel ? (
                      <span className="mobile-activity-card__race mobile-activity-card__effect">
                        {effectLabel}
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="mobile-activity-card__name">
                  {activity.activityName ?? "Untitled run"}
                </div>
                <div className="mobile-activity-card__stats">
                  <span>{formatDistanceKm(activity.distanceM)}</span>
                  <span>{formatDuration(activity.durationS)}</span>
                  <span>{formatPace(activity.averagePaceSPerKm)}</span>
                  <span>{formatHr(activity.averageHr)}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
