"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { CoachAnalyse } from "@/components/coach/CoachAnalyse";
import { DesktopModuleShell } from "@/components/home/DesktopModuleShell";
import { WorkoutFueling } from "@/components/workouts/WorkoutFueling";
import { WorkoutNote } from "@/components/workouts/WorkoutNote";
import { WorkoutPlanLink } from "@/components/workouts/WorkoutPlanLink";
import { WorkoutTags } from "@/components/workouts/WorkoutTags";
import type {
  ActivityDetail,
  ActivityLap,
  WorkoutStepComparison,
} from "@/lib/activities";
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
import {
  DEFAULT_HOME_MODULE,
  HOME_MODULES,
  resolveHomeModuleId,
  type HomeModuleId,
} from "@/lib/homeModule";
import { serializeHomeSearchParams } from "@/lib/homeUrl";
import { isIntervalWorkIntensity } from "@/lib/workoutCompare";

/** "all" shows every lap; other values are lowercase FIT intensity keys */
type LapTypeFilterId = "all" | string;

/** Title-case FIT intensity labels for the laps table */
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

/** Unique intensity values present on this activity's laps, first-seen order */
function uniqueLapIntensities(laps: ActivityLap[]): string[] {
  const seen = new Set<string>();
  const types: string[] = [];
  for (const lap of laps) {
    const intensity = lap.intensity?.trim().toLowerCase();
    if (!intensity || seen.has(intensity)) continue;
    seen.add(intensity);
    types.push(intensity);
  }
  return types;
}

/** Whether a lap matches the active type filter */
function matchesLapTypeFilter(
  lap: ActivityLap,
  filter: LapTypeFilterId,
): boolean {
  if (filter === "all") return true;
  return (lap.intensity ?? "").toLowerCase() === filter;
}

/**
 * Loads the course-shape SVG and inlines it so app theme tokens can override
 * the file's prefers-color-scheme strokes (see garmin-data schema notes).
 * Category modifier selects the stroke color (issue #12).
 */
function CourseThumbnail({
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
      className={`course-thumb course-thumb--${category}`}
      role="img"
      aria-label="Course shape"
      // Trusted SVG generated locally by garmin-data from FIT GPS points
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}

/** One plan-vs-actual comparison row (single executed interval) */
function WorkoutCompareRow({
  step,
  displayIndex,
}: {
  step: WorkoutStepComparison;
  /** 1-based index in the currently visible filtered list */
  displayIndex: number;
}) {
  const typeLabel = step.name?.trim()
    ? step.name
    : formatLapIntensity(step.intensity);
  const paceClass =
    step.paceInTarget == null
      ? undefined
      : step.paceInTarget
        ? "workout-compare__pace--in"
        : "workout-compare__pace--out";

  return (
    <tr>
      <td>{displayIndex}</td>
      <td>{typeLabel}</td>
      <td>{formatDistanceKm(step.plannedDistanceM)}</td>
      <td>{formatDistanceKm(step.actualDistanceM)}</td>
      <td>
        {formatPaceRange(
          step.plannedPaceSPerKmLow,
          step.plannedPaceSPerKmHigh,
        )}
      </td>
      <td className={paceClass}>{formatPace(step.actualPaceSPerKm)}</td>
    </tr>
  );
}

/** Detail page wrapper with Suspense for useSearchParams */
export default function ActivityDetailPage() {
  return (
    <Suspense fallback={<p className="muted">Loading activity…</p>}>
      <ActivityDetailContent />
    </Suspense>
  );
}

/** Loads and renders a single running activity with FIT laps */
function ActivityDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lapTypeFilter, setLapTypeFilter] = useState<LapTypeFilterId>("all");
  /** When on, hide warmup / recovery / cooldown / other non-work steps */
  const [intervalsOnly, setIntervalsOnly] = useState(true);

  // Highlight the module that opened this detail page in the left nav
  const activeModule: HomeModuleId =
    resolveHomeModuleId(searchParams.get("module")) ?? DEFAULT_HOME_MODULE;

  // Return to the source home module with whatever context the list passed through
  const backHref = useMemo(() => {
    const query = serializeHomeSearchParams(
      new URLSearchParams(searchParams.toString()),
    );
    return query ? `/?${query}` : "/";
  }, [searchParams]);

  // Label the back link with the originating module when known
  const backLabel = useMemo(() => {
    const moduleParam = searchParams.get("module");
    const resolved = resolveHomeModuleId(moduleParam);
    if (resolved) {
      return `← Back to ${HOME_MODULES[resolved].label}`;
    }
    return "← Back to list";
  }, [searchParams]);

  /** Leave detail and open the chosen home leaf */
  const handleModuleChange = (moduleId: HomeModuleId) => {
    router.push(`/?module=${moduleId}`);
  };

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
          setLapTypeFilter("all");
          setIntervalsOnly(true);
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

  // Filter chips come only from intensities present on this activity
  const lapTypeOptions = useMemo(() => {
    if (!activity) return [] as string[];
    return uniqueLapIntensities(activity.laps);
  }, [activity]);

  // Visible laps for the active type filter
  const filteredLaps = useMemo(() => {
    if (!activity) return [];
    return activity.laps.filter((lap) =>
      matchesLapTypeFilter(lap, lapTypeFilter),
    );
  }, [activity, lapTypeFilter]);

  // Fastest lap across the whole activity (lowest positive pace)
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

  // Plan-vs-actual rows, optionally limited to interval/active work steps
  const visibleWorkoutSteps = useMemo(() => {
    const steps = activity?.workoutComparison?.steps ?? [];
    if (!intervalsOnly) return steps;
    return steps.filter((step) => isIntervalWorkIntensity(step.intensity));
  }, [activity, intervalsOnly]);

  if (loading) {
    return (
      <DesktopModuleShell
        activeModule={activeModule}
        onModuleChange={handleModuleChange}
      >
        <p className="muted">Loading activity…</p>
      </DesktopModuleShell>
    );
  }

  if (error) {
    return (
      <DesktopModuleShell
        activeModule={activeModule}
        onModuleChange={handleModuleChange}
      >
        <Link className="back-link" href={backHref}>
          {backLabel}
        </Link>
        <p className="error">{error}</p>
      </DesktopModuleShell>
    );
  }

  if (!activity) {
    return (
      <DesktopModuleShell
        activeModule={activeModule}
        onModuleChange={handleModuleChange}
      >
        <Link className="back-link" href={backHref}>
          {backLabel}
        </Link>
        <p className="muted">Activity not found.</p>
      </DesktopModuleShell>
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
    <DesktopModuleShell
      activeModule={activeModule}
      onModuleChange={handleModuleChange}
    >
      <Link className="back-link" href={backHref}>
        {backLabel}
      </Link>

      <section className="panel">
        <div className="detail-header">
          <div className="detail-header__text">
            <h2 className="detail-title">
              {activity.activityName ?? "Untitled run"}
            </h2>
            <p className="detail-meta">
              {formatDate(activity.calendarDate)}
              {activity.activityTypeKey
                ? ` · ${activity.activityTypeKey}`
                : ""}
              {activity.startTimeLocal
                ? ` · ${activity.startTimeLocal}`
                : ""}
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

      {/* Manual link to a scheduled plan day (feeds coach analysis) */}
      <WorkoutPlanLink activityId={activity.activityId} />

      {/* Lap table first; notes / plan compare / coach follow below (issue #8) */}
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
                className={
                  lapTypeFilter === "all" ? "btn btn--active" : "btn"
                }
                aria-pressed={lapTypeFilter === "all"}
                onClick={() => setLapTypeFilter("all")}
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
                    onClick={() => setLapTypeFilter(intensity)}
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
                      className={isFastest ? "splits-table__row--fastest" : undefined}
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

      {/* Athlete context saved with the workout and sent to coach analysis */}
      <WorkoutNote activityId={activity.activityId} />

      {/* Gel / water log toggled from the fueling icon; feeds coach analysis */}
      <WorkoutFueling activityId={activity.activityId} />

      {activity.workoutComparison ? (
        <section className="panel">
          <div className="splits-header">
            <h3 className="splits-title">
              {activity.workoutComparison.workoutName
                ? `Plan vs actual · ${activity.workoutComparison.workoutName}`
                : "Plan vs actual"}
            </h3>
            <label className="toggle">
              <span className="toggle__label">Intervals only</span>
              <input
                type="checkbox"
                role="switch"
                // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                suppressHydrationWarning
                className="toggle__input"
                checked={intervalsOnly}
                aria-checked={intervalsOnly}
                onChange={(event) => setIntervalsOnly(event.target.checked)}
              />
              <span className="toggle__track" aria-hidden="true">
                <span className="toggle__thumb" />
              </span>
            </label>
          </div>
          {visibleWorkoutSteps.length === 0 ? (
            <p className="muted">
              {intervalsOnly
                ? "No interval steps to compare. Turn off “Intervals only” to see all matched steps."
                : "No matched plan steps to compare."}
            </p>
          ) : (
            <div className="activity-list-wrap">
              <table className="splits-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Type</th>
                    <th>Planned dist</th>
                    <th>Actual dist</th>
                    <th>Planned pace</th>
                    <th>Actual pace</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleWorkoutSteps.map((step, index) => (
                    <WorkoutCompareRow
                      key={`${step.stepIndex}-${step.executionIndex}`}
                      step={step}
                      displayIndex={index + 1}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      <CoachAnalyse activityId={activity.activityId} />
    </DesktopModuleShell>
  );
}
