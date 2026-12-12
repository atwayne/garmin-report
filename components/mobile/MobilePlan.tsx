"use client";

import { useEffect, useMemo, useState } from "react";
import { toLocalDateString } from "@/lib/format";
import { canExportPlanDayIcs } from "@/lib/icalendar";
import { buildPlanOverview, isPlanRestDay } from "@/lib/planOverview";
import type {
  PlanGoal,
  PlanPhase,
  StructuredTrainingPlan,
} from "@/lib/planTypes";

type PlanApiState = {
  goal: PlanGoal;
  plan: StructuredTrainingPlan | null;
  completedPlanDates?: string[];
  error?: string;
};

/** True when today's local calendar date falls inside the phase window */
function isCurrentPhase(phase: PlanPhase, today: string): boolean {
  return phase.startDate <= today && today <= phase.endDate;
}

/** Inline calendar URL for one plan day, using the viewer's local today */
function planDayCalendarHref(date: string, today: string): string {
  return `/api/plan/calendar/${encodeURIComponent(date)}.ics?today=${encodeURIComponent(today)}`;
}

/** Calendar / .ics export glyph (matches desktop Plan export) */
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

/** Read-only upcoming training plan for phones and tablets */
export function MobilePlan() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<StructuredTrainingPlan | null>(null);
  const [goal, setGoal] = useState<PlanGoal | null>(null);
  const [completedPlanDates, setCompletedPlanDates] = useState<string[]>([]);
  const today = toLocalDateString(new Date());

  useEffect(() => {
    let cancelled = false;

    async function loadPlan() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/plan");
        const data = (await response.json()) as PlanApiState;
        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load training plan");
        }
        if (cancelled) return;
        setPlan(data.plan);
        setGoal(data.goal);
        setCompletedPlanDates(data.completedPlanDates ?? []);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load plan");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPlan();
    return () => {
      cancelled = true;
    };
  }, []);

  const overview = useMemo(() => {
    if (!plan) return null;
    return buildPlanOverview({
      phases: plan.phases,
      upcomingDays: plan.upcomingDays,
      eventDate: goal?.eventDate ?? "",
      today,
      completedPlanDates,
    });
  }, [plan, goal?.eventDate, today, completedPlanDates]);

  const currentPhase = plan?.phases.find((phase) =>
    isCurrentPhase(phase, today),
  );

  if (loading) {
    return <p className="muted">Loading training plan…</p>;
  }

  if (error) {
    return <p className="error">{error}</p>;
  }

  if (!plan) {
    return (
      <section className="mobile-card">
        <h2 className="mobile-card__title">Upcoming plan</h2>
        <p className="muted">
          No training plan is saved yet. Build one from the desktop Plan
          module, then check upcoming days here.
        </p>
      </section>
    );
  }

  return (
    <div className="mobile-plan">
      {overview ? (
        <section className="mobile-card" aria-label="Training overview">
          <h2 className="mobile-card__title">This week</h2>
          <dl className="mobile-plan__overview">
            <div>
              <dt>Progress</dt>
              <dd>{overview.progressLabel}</dd>
            </div>
            {overview.raceCountdownLabel ? (
              <div>
                <dt>Race</dt>
                <dd>{overview.raceCountdownLabel}</dd>
              </div>
            ) : null}
            <div className="mobile-plan__overview-next">
              <dt>Next</dt>
              <dd>
                {overview.nextWorkout ? (
                  <>
                    <span className="mobile-plan__next-title">
                      {overview.nextWorkout.title}
                    </span>
                    <span className="muted">
                      {overview.nextWorkout.date === today
                        ? "Today"
                        : overview.nextWorkout.date}
                      {overview.nextWorkout.distanceKm != null
                        ? ` · ${overview.nextWorkout.distanceKm} km`
                        : ""}
                      {` · ${overview.nextWorkout.type}`}
                    </span>
                  </>
                ) : (
                  <span className="muted">No upcoming workout</span>
                )}
              </dd>
            </div>
          </dl>
        </section>
      ) : null}

      {currentPhase ? (
        <section className="mobile-card">
          <h2 className="mobile-card__title">Current phase</h2>
          <p className="mobile-plan__phase-name">{currentPhase.name}</p>
          <p className="muted">
            {currentPhase.startDate} → {currentPhase.endDate}
          </p>
          {currentPhase.focus ? <p>{currentPhase.focus}</p> : null}
        </section>
      ) : null}

      {plan.summary ? (
        <section className="mobile-card">
          <h2 className="mobile-card__title">Plan summary</h2>
          <p className="mobile-plan__summary">{plan.summary}</p>
        </section>
      ) : null}

      <section className="mobile-card">
        <h2 className="mobile-card__title">Upcoming days</h2>
        {plan.upcomingDays.length === 0 ? (
          <p className="muted">No upcoming days in the saved plan.</p>
        ) : (
          <ul className="mobile-plan__days">
            {plan.upcomingDays.map((day) => {
              const isToday = day.date === today;
              const completed = completedPlanDates.includes(day.date);
              const rest = isPlanRestDay(day);
              // Future (today or later) unfinished workouts only — past days stay hidden
              const canExportIcs = canExportPlanDayIcs(day, {
                today,
                completedDates: completedPlanDates,
              });
              return (
                <li
                  key={day.date}
                  className={
                    isToday
                      ? "mobile-plan__day mobile-plan__day--today"
                      : "mobile-plan__day"
                  }
                >
                  <div className="mobile-plan__when">
                    <span className="mobile-plan__date">{day.date}</span>
                    <span className="muted">{day.dayOfWeek}</span>
                    {isToday ? (
                      <span className="mobile-plan__badge">Today</span>
                    ) : null}
                    {completed ? (
                      <span className="mobile-plan__badge">Done</span>
                    ) : null}
                    <span
                      className={
                        rest
                          ? "mobile-plan__type mobile-plan__type--rest"
                          : "mobile-plan__type"
                      }
                    >
                      {day.type}
                    </span>
                    {canExportIcs ? (
                      <a
                        className="mobile-plan__export"
                        href={planDayCalendarHref(day.date, today)}
                        title="Add this workout to calendar"
                        aria-label={`Export ${day.title || day.type} on ${day.date} to iCalendar`}
                      >
                        <ExportIcsIcon />
                      </a>
                    ) : null}
                  </div>
                  <div className="mobile-plan__day-title">{day.title}</div>
                  {day.description ? (
                    <p className="mobile-plan__description">{day.description}</p>
                  ) : null}
                  {day.distanceKm != null ? (
                    <p className="muted">{day.distanceKm} km</p>
                  ) : null}
                  {day.notes ? (
                    <p className="mobile-plan__notes muted">{day.notes}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
