"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ActivityList } from "@/components/workouts/ActivityList";
import type { ActivitySummary } from "@/lib/activities";
import { isPlanRestDay } from "@/lib/planOverview";
import type { PlanDayWorkout } from "@/lib/planTypes";
import {
  formatTodayRangeLabel,
  getTodayRanges,
  type TodayDateRange,
} from "@/lib/todayRanges";

type TodayModuleProps = {
  /** Whether Today is the selected home tab (gates refresh while visible) */
  active: boolean;
};

/** GET /api/activities payload used by Today blocks */
type ActivitiesApiResponse = {
  activities?: ActivitySummary[];
  error?: string;
};

/** GET /api/plan/days payload for the Plan today block */
type PlanDaysApiResponse = {
  days?: PlanDayWorkout[];
  /** Planned dates with at least one linked completed activity */
  completedDates?: string[];
  error?: string;
};

/** Which calendar day the Plan panel is highlighting */
type PlanPanelFocus = "today" | "tomorrow";

/** Activity list state for one inclusive date range */
type ActivityPeriodState = {
  range: TodayDateRange;
  activities: ActivitySummary[];
  loading: boolean;
  error: string | null;
};

/** Shared empty list state before the first fetch */
function emptyActivityPeriod(range: TodayDateRange): ActivityPeriodState {
  return {
    range,
    activities: [],
    loading: true,
    error: null,
  };
}

/**
 * Morning-focused home module: today's plan + runs side by side, then
 * full activity lists for year-ago windows (not totals-only summaries).
 */
export function TodayModule({ active }: TodayModuleProps) {
  const [ranges] = useState(() => getTodayRanges());

  const [planDay, setPlanDay] = useState<PlanDayWorkout | null>(null);
  const [planLoading, setPlanLoading] = useState(true);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planMissing, setPlanMissing] = useState(false);
  /** After today's workout is linked/complete, the panel advances to tomorrow */
  const [planFocus, setPlanFocus] = useState<PlanPanelFocus>("today");
  const [planTodayCompleted, setPlanTodayCompleted] = useState(false);

  const [todayActivities, setTodayActivities] = useState<ActivityPeriodState>(
    () => emptyActivityPeriod({ from: ranges.today, to: ranges.today }),
  );
  const [lastYearWeekActivities, setLastYearWeekActivities] =
    useState<ActivityPeriodState>(() =>
      emptyActivityPeriod(ranges.lastYearWeek),
    );
  const [todayLastYearActivities, setTodayLastYearActivities] =
    useState<ActivityPeriodState>(() =>
      emptyActivityPeriod({
        from: ranges.todayLastYear,
        to: ranges.todayLastYear,
      }),
    );

  /**
   * Load today's plan prescription.
   * When today's workout is already completed (activity → plan link),
   * advance the panel to tomorrow's prescription instead.
   */
  const loadPlanToday = useCallback(async () => {
    setPlanLoading(true);
    setPlanError(null);
    try {
      // One request covers today + tomorrow so we can advance without a second round-trip
      const params = new URLSearchParams({
        from: ranges.today,
        to: ranges.tomorrow,
      });
      const response = await fetch(`/api/plan/days?${params.toString()}`);
      const data = (await response.json()) as PlanDaysApiResponse;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load today's plan");
      }

      const days = data.days ?? [];
      const completed = new Set(
        (data.completedDates ?? []).map((date) => date.trim()).filter(Boolean),
      );
      const todayDay =
        days.find((day) => day.date === ranges.today) ?? null;
      const tomorrowDay =
        days.find((day) => day.date === ranges.tomorrow) ?? null;
      // Completion matches Plan overview: a linked activity marks the day done
      const todayDone =
        todayDay != null && completed.has(ranges.today);

      if (todayDone) {
        setPlanDay(tomorrowDay);
        setPlanFocus("tomorrow");
        setPlanTodayCompleted(true);
        setPlanMissing(tomorrowDay == null);
      } else {
        setPlanDay(todayDay);
        setPlanFocus("today");
        setPlanTodayCompleted(false);
        setPlanMissing(todayDay == null);
      }
    } catch (err) {
      setPlanDay(null);
      setPlanMissing(false);
      setPlanFocus("today");
      setPlanTodayCompleted(false);
      setPlanError(
        err instanceof Error ? err.message : "Failed to load today's plan",
      );
    } finally {
      setPlanLoading(false);
    }
  }, [ranges.today, ranges.tomorrow]);

  /** Fetch the full activity list for one inclusive range */
  const loadActivityPeriod = useCallback(
    async (
      range: TodayDateRange,
      setState: (value: ActivityPeriodState) => void,
    ) => {
      setState({
        range,
        activities: [],
        loading: true,
        error: null,
      });
      try {
        const params = new URLSearchParams({
          from: range.from,
          to: range.to,
        });
        const response = await fetch(`/api/activities?${params.toString()}`);
        const data = (await response.json()) as ActivitiesApiResponse;
        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load activities");
        }
        setState({
          range,
          activities: data.activities ?? [],
          loading: false,
          error: null,
        });
      } catch (err) {
        setState({
          range,
          activities: [],
          loading: false,
          error:
            err instanceof Error ? err.message : "Failed to load activities",
        });
      }
    },
    [],
  );

  /** Refresh every Today block from the APIs */
  const loadAll = useCallback(async () => {
    await Promise.all([
      loadPlanToday(),
      loadActivityPeriod(
        { from: ranges.today, to: ranges.today },
        setTodayActivities,
      ),
      loadActivityPeriod(ranges.lastYearWeek, setLastYearWeekActivities),
      loadActivityPeriod(
        { from: ranges.todayLastYear, to: ranges.todayLastYear },
        setTodayLastYearActivities,
      ),
    ]);
  }, [
    loadPlanToday,
    loadActivityPeriod,
    ranges.lastYearWeek,
    ranges.today,
    ranges.todayLastYear,
  ]);

  // Initial load once the module mounts (panels stay mounted on the home page)
  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Soft refresh while the Today tab is visible
  useEffect(() => {
    if (!active) return;
    const refresh = () => {
      void loadAll();
    };
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [active, loadAll]);

  return (
    <div className="today-module">
      <div className="today-module__sections">
        {/* Plan today + completed activities: two panel boxes on one row */}
        <div className="today-module__row">
          <section
            className="panel today-module__section"
            aria-labelledby="today-plan-heading"
          >
            <header className="today-module__section-header">
              <h2 id="today-plan-heading" className="today-module__title">
                {planFocus === "tomorrow" ? "Plan tomorrow" : "Plan today"}
              </h2>
              <p className="today-module__period muted">
                {planFocus === "tomorrow" ? ranges.tomorrow : ranges.today}
              </p>
            </header>
            {planLoading ? (
              <p className="muted">Loading today&apos;s plan…</p>
            ) : planError ? (
              <p className="error today-module__error" role="alert">
                {planError}
              </p>
            ) : planMissing || planDay == null ? (
              <p className="today-module__empty muted">
                {planFocus === "tomorrow"
                  ? "Today's plan is done, and there is no prescription for tomorrow yet. Generate or refresh a plan in the Plan module when you are ready."
                  : "No training plan for today. Generate or refresh a plan in the Plan module when you are ready."}
              </p>
            ) : (
              <TodayPlanCard
                day={planDay}
                todayCompleted={planTodayCompleted}
              />
            )}
          </section>

          <section
            className="panel today-module__section"
            aria-labelledby="today-completed-heading"
          >
            <header className="today-module__section-header">
              <h2
                id="today-completed-heading"
                className="today-module__title"
              >
                Completed activities
              </h2>
              <p className="today-module__period muted">{ranges.today}</p>
            </header>
            <TodayActivityPeriod
              state={todayActivities}
              emptyMessage="No runs completed today yet."
            />
          </section>
        </div>

        {/* Full run list for the aligned calendar week one year earlier */}
        <section
          className="panel today-module__section"
          aria-labelledby="today-week-last-year-heading"
        >
          <header className="today-module__section-header">
            <h2
              id="today-week-last-year-heading"
              className="today-module__title"
            >
              This week last year
            </h2>
            <p className="today-module__period muted">
              Aligned week {formatTodayRangeLabel(ranges.lastYearWeek)} (this
              week is {formatTodayRangeLabel(ranges.thisWeek)})
            </p>
          </header>
          <TodayActivityPeriod
            state={lastYearWeekActivities}
            emptyMessage="No runs in that week last year."
          />
        </section>

        {/* Full run list for the same calendar date one year earlier */}
        <section
          className="panel today-module__section"
          aria-labelledby="today-day-last-year-heading"
        >
          <header className="today-module__section-header">
            <h2
              id="today-day-last-year-heading"
              className="today-module__title"
            >
              Today last year
            </h2>
            <p className="today-module__period muted">
              {ranges.todayLastYear} (today is {ranges.today})
            </p>
          </header>
          <TodayActivityPeriod
            state={todayLastYearActivities}
            emptyMessage="No runs on that date last year."
          />
        </section>
      </div>
    </div>
  );
}

/** Compact plan prescription for a single day (reuses plan-day type chips) */
function TodayPlanCard({
  day,
  todayCompleted,
}: {
  day: PlanDayWorkout;
  /** True when the card is showing tomorrow because today's workout is done */
  todayCompleted: boolean;
}) {
  const rest = isPlanRestDay(day);
  return (
    <article className="today-plan">
      {todayCompleted ? (
        <p className="today-plan__advance muted">
          Today&apos;s plan is done. Next up:
        </p>
      ) : null}
      <div className="today-plan__when">
        <span
          className={`plan-days__type plan-days__type--${day.type.toLowerCase()}`}
        >
          {day.type}
        </span>
        <span className="today-plan__dow muted">{day.dayOfWeek}</span>
      </div>
      <div className="today-plan__title">
        {day.title || (rest ? "Rest" : day.type)}
      </div>
      {day.description ? (
        <div className="today-plan__description">{day.description}</div>
      ) : null}
      {day.distanceKm != null ? (
        <div className="today-plan__extra muted">{day.distanceKm} km</div>
      ) : null}
      {day.notes ? (
        <div className="today-plan__notes muted">{day.notes}</div>
      ) : null}
      <p className="today-plan__link muted">
        <Link href="/?module=plan">Open Plan</Link> for the full week.
      </p>
    </article>
  );
}

type TodayActivityPeriodProps = {
  state: ActivityPeriodState;
  /** Shown when the period finished loading with zero runs */
  emptyMessage: string;
};

/** Full activity table for a Today period, with an honest empty state */
function TodayActivityPeriod({
  state,
  emptyMessage,
}: TodayActivityPeriodProps) {
  if (state.error) {
    return (
      <p className="error today-module__error" role="alert">
        {state.error}
      </p>
    );
  }

  if (!state.loading && state.activities.length === 0) {
    return <p className="today-module__empty muted">{emptyMessage}</p>;
  }

  // Carry module so activity detail can return to Today instead of Workouts
  return (
    <ActivityList
      activities={state.activities}
      queryString="module=today"
      loading={state.loading}
    />
  );
}
