"use client";

import type { RecentWorkoutSummary } from "@/lib/formatRecentWorkouts";
import {
  isPlanRestDay,
  type PlanOverview,
} from "@/lib/planOverview";
import type {
  PlanDayWorkout,
  PlanPhase,
  StructuredTrainingPlan,
} from "@/lib/planTypes";

/** Busy flags shared with PlanModule action handlers */
type PlanResultsBusy =
  | "idle"
  | "saving-goal"
  | "saving-prefs"
  | "building"
  | "refreshing"
  | "saving-plan"
  | "exporting";

/** One calendar day bucket for the completed-activities list */
type CompletedDayGroup = {
  date: string;
  dayOfWeek: string;
  activities: RecentWorkoutSummary[];
};

/** How many upcoming days stay visible before the expand control */
const UPCOMING_DAYS_COLLAPSED = 4;

/** Local weekday label for a YYYY-MM-DD calendar date */
function weekdayLabelForDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "long",
  });
}

/**
 * Group recent workout summaries by calendar date (newest first).
 * Multiple activities on the same day stay in start-time order from the API.
 */
function groupCompletedByDate(
  activities: RecentWorkoutSummary[],
): CompletedDayGroup[] {
  const groups: CompletedDayGroup[] = [];
  const indexByDate = new Map<string, number>();

  for (const activity of activities) {
    const date = activity.calendarDate ?? "unknown-date";
    const existing = indexByDate.get(date);
    if (existing != null) {
      groups[existing].activities.push(activity);
      continue;
    }
    indexByDate.set(date, groups.length);
    groups.push({
      date,
      dayOfWeek: date === "unknown-date" ? "" : weekdayLabelForDate(date),
      activities: [activity],
    });
  }

  return groups;
}

/**
 * True when today's local calendar date falls inside the phase window
 * (inclusive YYYY-MM-DD bounds; lexicographic compare is safe for ISO dates).
 */
function isCurrentPhase(phase: PlanPhase, today: string): boolean {
  return phase.startDate <= today && today <= phase.endDate;
}

/** Prefer a readable local timestamp when the saved ISO string parses */
function formatSavedAt(savedAt: string): string {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return savedAt;
  return date.toLocaleString();
}

/** Calendar / .ics export glyph (matches Events module) */
function ExportIcsIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="3"
        y="5"
        width="18"
        height="16"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M3 10h18M8 3v4M16 3v4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

type PlanResultsProps = {
  /** Structured plan when one exists; null shows the empty-state copy */
  plan: StructuredTrainingPlan | null;
  /** Compact overview strip derived from the plan */
  overview: PlanOverview | null;
  /** Local today (YYYY-MM-DD) for "Today" badges and next-workout labels */
  today: string;
  unsavedPlan: boolean;
  model: string | null;
  updatedAt: string | null;
  completedRange: { from: string; to: string } | null;
  completedLoading: boolean;
  completedError: string | null;
  completedActivities: RecentWorkoutSummary[];
  completedPlanDates: string[];
  upcomingDaysExpanded: boolean;
  readyToBuild: boolean;
  busy: PlanResultsBusy;
  refreshing: boolean;
  onRefreshUpcoming: () => void;
  onExportPlanDayIcs: (day: PlanDayWorkout) => void;
  onToggleUpcomingDaysExpanded: () => void;
};

/**
 * Training overview plus structured plan output: completed activities,
 * phases, and upcoming days.
 */
export function PlanResults({
  plan,
  overview,
  today,
  unsavedPlan,
  model,
  updatedAt,
  completedRange,
  completedLoading,
  completedError,
  completedActivities,
  completedPlanDates,
  upcomingDaysExpanded,
  readyToBuild,
  busy,
  refreshing,
  onRefreshUpcoming,
  onExportPlanDayIcs,
  onToggleUpcomingDaysExpanded,
}: PlanResultsProps) {
  const completedGroups = groupCompletedByDate(completedActivities);

  return (
    <>
      {/* Compact training overview: dates, progress, race countdown, next workout */}
      {overview ? (
        <div className="plan-overview" aria-label="Training overview">
          <div className="plan-overview__grid">
            <div className="plan-overview__item">
              <span className="plan-overview__label">Plan</span>
              <span className="plan-overview__value plan-overview__value--inline">
                {overview.startDate}
                <span className="plan-overview__sep">→</span>
                {overview.endDate}
              </span>
            </div>
            <div className="plan-overview__item">
              <span className="plan-overview__label">Progress</span>
              <span className="plan-overview__value">
                {overview.progressLabel}
              </span>
            </div>
            {overview.raceCountdownLabel ? (
              <div className="plan-overview__item">
                <span className="plan-overview__label">Race</span>
                <span className="plan-overview__value">
                  {overview.raceCountdownLabel}
                </span>
              </div>
            ) : null}
            <div className="plan-overview__item plan-overview__item--next">
              <span className="plan-overview__label">Next</span>
              {overview.nextWorkout ? (
                <span className="plan-overview__value plan-overview__value--stack">
                  <span className="plan-overview__next-title">
                    {overview.nextWorkout.title}
                  </span>
                  <span className="plan-overview__next-meta muted">
                    {overview.nextWorkout.date === today
                      ? "Today"
                      : overview.nextWorkout.date}
                    {overview.nextWorkout.distanceKm != null
                      ? ` · ${overview.nextWorkout.distanceKm} km`
                      : ""}
                    {` · ${overview.nextWorkout.type}`}
                  </span>
                </span>
              ) : (
                <span className="plan-overview__value muted">
                  No upcoming workout
                </span>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Structured plan output */}
      {plan ? (
        <div className="plan-result">
          <div className="plan-result__meta muted">
            {unsavedPlan ? "Unsaved plan" : "Saved plan"}
            {model ? ` · via ${model}` : ""}
            {!unsavedPlan && updatedAt ? ` · ${formatSavedAt(updatedAt)}` : ""}
          </div>

          {/* Recent recorded runs: last three days, multiple per day allowed */}
          <div className="plan-result__section plan-completed">
            <h3 className="plan-result__heading">Completed activities</h3>
            {completedRange ? (
              <p className="plan-completed__range muted">
                {completedRange.from} → {completedRange.to}
              </p>
            ) : null}
            {completedLoading ? (
              <p className="muted">Loading recent activities…</p>
            ) : completedError ? (
              <p className="error">{completedError}</p>
            ) : completedGroups.length === 0 ? (
              <p className="muted">
                No recorded running workouts in the last three days.
              </p>
            ) : (
              <ul className="plan-completed__days">
                {completedGroups.map((group) => (
                  <li key={group.date} className="plan-completed__day">
                    <div className="plan-completed__when">
                      <span className="plan-completed__date">{group.date}</span>
                      {group.dayOfWeek ? (
                        <span className="plan-completed__dow muted">
                          {group.dayOfWeek}
                        </span>
                      ) : null}
                      {group.date === today ? (
                        <span className="plan-days__today-badge">Today</span>
                      ) : null}
                      {group.activities.length > 1 ? (
                        <span className="plan-completed__count muted">
                          {group.activities.length} activities
                        </span>
                      ) : null}
                    </div>
                    <ul className="plan-completed__activities">
                      {group.activities.map((activity) => (
                        <li
                          key={activity.activityId}
                          className="plan-completed__activity"
                        >
                          <div className="plan-completed__name">
                            {activity.activityName}
                          </div>
                          <div className="plan-completed__detail">
                            {activity.detail}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {plan.summary ? (
            <p className="plan-result__summary">{plan.summary}</p>
          ) : null}

          {/* Phases + near-term week side by side on wider viewports */}
          <div className="plan-result__columns">
            <div className="plan-result__section">
              <h3 className="plan-result__heading">Phases</h3>
              <ul className="plan-phases">
                {plan.phases.map((phase) => {
                  const current = isCurrentPhase(phase, today);
                  return (
                    <li
                      key={`${phase.name}-${phase.startDate}`}
                      className={
                        current
                          ? "plan-phases__item plan-phases__item--current"
                          : "plan-phases__item"
                      }
                      aria-current={current ? "true" : undefined}
                    >
                      <div className="plan-phases__name-row">
                        <div className="plan-phases__name">{phase.name}</div>
                        {current ? (
                          <span className="plan-phases__current-badge">
                            Current
                          </span>
                        ) : null}
                      </div>
                      <div className="plan-phases__dates muted">
                        {phase.startDate} → {phase.endDate}
                      </div>
                      {phase.focus ? (
                        <div className="plan-phases__focus">{phase.focus}</div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="plan-result__section">
              {/* Heading + quick refresh (same action as bottom “Refresh upcoming 7 days”) */}
              <div className="plan-result__heading-row">
                <h3 className="plan-result__heading">Upcoming days</h3>
                <div className="plan-result__heading-actions">
                  <button
                    type="button"
                    className="plan-days__refresh"
                    disabled={busy !== "idle" || !readyToBuild}
                    aria-label={
                      refreshing
                        ? "Refreshing upcoming days"
                        : "Refresh upcoming 7 days"
                    }
                    title="Refresh upcoming 7 days"
                    onClick={onRefreshUpcoming}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                      className={
                        refreshing
                          ? "plan-days__refresh-icon plan-days__refresh-icon--spin"
                          : "plan-days__refresh-icon"
                      }
                    >
                      <path
                        d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>
              <ul className="plan-days">
                {(upcomingDaysExpanded
                  ? plan.upcomingDays
                  : plan.upcomingDays.slice(0, UPCOMING_DAYS_COLLAPSED)
                ).map((day) => {
                  const isToday = day.date === today;
                  const dayCompleted = completedPlanDates.includes(day.date);
                  const canExportIcs = !isPlanRestDay(day) && !dayCompleted;
                  return (
                    <li
                      key={day.date}
                      className={
                        isToday
                          ? "plan-days__item plan-days__item--today"
                          : "plan-days__item"
                      }
                      aria-current={isToday ? "date" : undefined}
                    >
                      <div className="plan-days__when">
                        <span className="plan-days__date">{day.date}</span>
                        <span className="plan-days__dow muted">
                          {day.dayOfWeek}
                        </span>
                        {isToday ? (
                          <span className="plan-days__today-badge">Today</span>
                        ) : null}
                        <span
                          className={`plan-days__type plan-days__type--${day.type.toLowerCase()}`}
                        >
                          {day.type}
                        </span>
                        <button
                          type="button"
                          className="plan-days__export"
                          disabled={busy !== "idle" || !canExportIcs}
                          title={
                            isPlanRestDay(day)
                              ? "Rest days are not exported"
                              : dayCompleted
                                ? "Completed workouts are not exported"
                                : "Export this workout as .ics"
                          }
                          aria-label={`Export ${day.title || day.type} on ${day.date} to iCalendar`}
                          onClick={() => onExportPlanDayIcs(day)}
                        >
                          <ExportIcsIcon />
                        </button>
                      </div>
                      <div className="plan-days__title">{day.title}</div>
                      <div className="plan-days__description">
                        {day.description}
                      </div>
                      {/* Distance only — omit the row when unset so empty days stay clean */}
                      {day.distanceKm != null ? (
                        <div className="plan-days__extra muted">
                          {day.distanceKm} km
                        </div>
                      ) : null}
                      {/* Coach purpose for this workout; skip when the LLM left notes null */}
                      {day.notes ? (
                        <div className="plan-days__notes muted">{day.notes}</div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {/* Fold/expand when the week has more days than the collapsed preview */}
              {plan.upcomingDays.length > UPCOMING_DAYS_COLLAPSED ? (
                <button
                  type="button"
                  className="plan-days__expand"
                  aria-expanded={upcomingDaysExpanded}
                  aria-label={
                    upcomingDaysExpanded
                      ? "Show fewer upcoming days"
                      : "Show all upcoming days"
                  }
                  title={
                    upcomingDaysExpanded
                      ? "Show fewer days"
                      : `Show ${plan.upcomingDays.length - UPCOMING_DAYS_COLLAPSED} more days`
                  }
                  onClick={onToggleUpcomingDaysExpanded}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    className={
                      upcomingDaysExpanded
                        ? "plan-days__expand-icon plan-days__expand-icon--up"
                        : "plan-days__expand-icon"
                    }
                  >
                    <path
                      d="M6 9l6 6 6-6"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <p className="muted plan-module__empty">
          {readyToBuild
            ? "Goal and preferences are ready — build a plan when you are set."
            : "Link a race from Events and open settings to choose training days, long-run day, and weekly mileage."}
        </p>
      )}
    </>
  );
}
