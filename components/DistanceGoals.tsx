"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { shiftDistanceGoalPeriod } from "@/lib/distanceGoalPeriods";
import {
  DISTANCE_GOAL_KINDS,
  distanceGoalPercent,
  kmToMeters,
  metersToGoalKm,
  type DistanceGoalKind,
  type DistanceGoalProgress,
} from "@/lib/distanceGoalTypes";
import { formatDistanceKm, guessShareRangeTitle } from "@/lib/format";

type DistanceGoalApiResponse = {
  goal?: DistanceGoalProgress;
  today?: string;
  error?: string;
};

type GoalCardState = {
  goal: DistanceGoalProgress | null;
  loading: boolean;
  error: string | null;
  /** Draft km string while editing; null when not editing */
  draftKm: string | null;
  saving: boolean;
};

/** Empty card state before the first fetch */
function emptyCardState(): GoalCardState {
  return {
    goal: null,
    loading: true,
    error: null,
    draftKm: null,
    saving: false,
  };
}

/** Human period label including year (e.g. "This week", "Week of Dec 15") */
function periodLabel(goal: DistanceGoalProgress): string {
  return guessShareRangeTitle(goal.start, goal.end);
}

/** One navigable week/month goal card with progress and optional editor */
function DistanceGoalCard({
  kind,
  label,
  unitHint,
  active,
}: {
  kind: DistanceGoalKind;
  label: string;
  unitHint: string;
  /** When false, skip focus/interval refreshes (inactive home tab) */
  active: boolean;
}) {
  const titleId = useId();
  const [state, setState] = useState<GoalCardState>(emptyCardState);
  /** Period start currently displayed (canonical Monday / 1st) */
  const [periodStart, setPeriodStart] = useState<string | null>(null);
  /** Ref so focus/interval refresh can skip without setState side effects */
  const draftKmRef = useRef<string | null>(null);
  draftKmRef.current = state.draftKm;

  /** Fetch one period; keep an open draft when the same period reloads */
  const loadGoal = useCallback(
    async (start: string | null, options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setState((prev) => ({ ...prev, loading: true, error: null }));
      }

      try {
        const params = new URLSearchParams({ kind });
        if (start) params.set("start", start);
        const response = await fetch(`/api/distance-goals?${params.toString()}`);
        const data = (await response.json()) as DistanceGoalApiResponse;
        if (!response.ok || !data.goal) {
          throw new Error(data.error ?? "Failed to load distance goal");
        }

        // Only write periodStart when resolving the initial "current" period
        if (start == null) {
          setPeriodStart(data.goal.start);
        }

        setState((prev) => {
          // Do not clobber an open editor when a background refresh lands
          const samePeriod = prev.goal?.start === data.goal!.start;
          const keepDraft = samePeriod && prev.draftKm != null;
          return {
            goal: data.goal!,
            loading: false,
            error: null,
            draftKm: keepDraft ? prev.draftKm : null,
            saving: keepDraft ? prev.saving : false,
          };
        });
      } catch (err) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error:
            err instanceof Error ? err.message : "Failed to load distance goal",
        }));
      }
    },
    [kind],
  );

  // Initial load + reload when the navigated period changes
  useEffect(() => {
    void loadGoal(periodStart);
  }, [loadGoal, periodStart]);

  // Refresh actual distance while the Workouts tab is visible
  useEffect(() => {
    if (!active || periodStart == null) return;

    const refresh = () => {
      // Skip overwrite while the athlete is typing a draft
      if (draftKmRef.current != null) return;
      void loadGoal(periodStart, { silent: true });
    };

    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [active, loadGoal, periodStart]);

  function shiftPeriod(direction: -1 | 1) {
    if (!state.goal) return;
    // Discard unsaved drafts when changing periods
    setState((prev) => ({ ...prev, draftKm: null, saving: false }));
    const next = shiftDistanceGoalPeriod(kind, state.goal.start, direction);
    setPeriodStart(next.start);
  }

  function beginEdit() {
    if (!state.goal?.editable) return;
    const initial =
      state.goal.targetDistanceM != null
        ? metersToGoalKm(state.goal.targetDistanceM)
        : "";
    setState((prev) => ({ ...prev, draftKm: initial, error: null }));
  }

  function cancelEdit() {
    setState((prev) => ({ ...prev, draftKm: null, saving: false }));
  }

  async function saveEdit() {
    if (!state.goal || state.draftKm == null) return;
    const km = Number(state.draftKm);
    if (!Number.isFinite(km) || km <= 0) {
      setState((prev) => ({
        ...prev,
        error: "Enter a positive distance in kilometers",
      }));
      return;
    }

    setState((prev) => ({ ...prev, saving: true, error: null }));
    try {
      const response = await fetch("/api/distance-goals", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          start: state.goal.start,
          targetDistanceM: kmToMeters(km),
        }),
      });
      const data = (await response.json()) as DistanceGoalApiResponse;
      if (!response.ok || !data.goal) {
        throw new Error(data.error ?? "Failed to save distance goal");
      }
      setState({
        goal: data.goal,
        loading: false,
        error: null,
        draftKm: null,
        saving: false,
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        saving: false,
        error:
          err instanceof Error ? err.message : "Failed to save distance goal",
      }));
    }
  }

  const goal = state.goal;
  const percent =
    goal != null
      ? distanceGoalPercent(goal.actualDistanceM, goal.targetDistanceM)
      : null;
  const barWidth =
    percent == null ? 0 : Math.min(100, Math.max(0, Math.round(percent)));

  return (
    <article className="distance-goal-card" aria-labelledby={titleId}>
      <div className="distance-goal-card__header">
        <div>
          <h3 id={titleId} className="distance-goal-card__title">
            {label}
          </h3>
          <p className="distance-goal-card__period muted">
            {goal ? periodLabel(goal) : "…"}
            {goal ? (
              <>
                {" · "}
                {goal.start} → {goal.end}
              </>
            ) : null}
          </p>
        </div>
        <div className="distance-goal-card__nav" role="group" aria-label={label}>
          <button
            type="button"
            className="btn distance-goal-card__step"
            aria-label={`Previous ${kind}`}
            disabled={state.loading || state.draftKm != null}
            onClick={() => shiftPeriod(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="btn distance-goal-card__step"
            aria-label={`Next ${kind}`}
            disabled={state.loading || state.draftKm != null}
            onClick={() => shiftPeriod(1)}
          >
            ›
          </button>
        </div>
      </div>

      {state.error ? (
        <p className="error distance-goal-card__error">{state.error}</p>
      ) : null}

      {state.loading && !goal ? (
        <p className="muted">Loading goal…</p>
      ) : goal ? (
        <>
          <p className="distance-goal-card__actual">
            {formatDistanceKm(goal.actualDistanceM)} recorded
            {goal.targetDistanceM == null ? (
              <span className="muted"> · No goal set</span>
            ) : (
              <span className="muted">
                {" "}
                of {formatDistanceKm(goal.targetDistanceM)} goal
              </span>
            )}
          </p>

          {goal.targetDistanceM != null ? (
            <div
              className="distance-goal-card__progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(percent ?? 0)}
              aria-label={`${label} progress`}
            >
              <div
                className="distance-goal-card__progress-bar"
                style={{ width: `${barWidth}%` }}
              />
              <span className="distance-goal-card__progress-label">
                {percent != null ? `${Math.round(percent)}%` : ""}
              </span>
            </div>
          ) : null}

          <p className="distance-goal-card__hint muted">Goal unit: {unitHint}</p>

          {state.draftKm != null ? (
            <div className="distance-goal-card__edit">
              <label className="distance-goal-card__field">
                <span className="distance-goal-card__field-label">Goal (km)</span>
                <input
                  className="distance-goal-card__input"
                  type="number"
                  min={0.01}
                  step={0.01}
                  inputMode="decimal"
                  value={state.draftKm}
                  disabled={state.saving}
                  onChange={(event) =>
                    setState((prev) => ({
                      ...prev,
                      draftKm: event.target.value,
                    }))
                  }
                />
              </label>
              <div className="distance-goal-card__actions">
                <button
                  type="button"
                  className="btn btn--active"
                  disabled={state.saving}
                  onClick={() => void saveEdit()}
                >
                  {state.saving ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={state.saving}
                  onClick={cancelEdit}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : goal.editable ? (
            <button
              type="button"
              className="btn"
              onClick={beginEdit}
            >
              {goal.targetDistanceM == null ? "Set goal" : "Edit goal"}
            </button>
          ) : (
            <p className="muted distance-goal-card__readonly">
              Past period — read only
            </p>
          )}
        </>
      ) : null}
    </article>
  );
}

type DistanceGoalsProps = {
  /** True while the Workouts home module is the active tab */
  active: boolean;
};

/**
 * Side-by-side weekly and monthly distance goals for the Workouts module.
 * Period navigation and targets are independent of report filters.
 */
export function DistanceGoals({ active }: DistanceGoalsProps) {
  return (
    <section className="panel distance-goals" aria-label="Distance goals">
      <div className="distance-goals__header">
        <h2 className="distance-goals__title">Distance goals</h2>
        <p className="distance-goals__copy muted">
          Set separate weekly and monthly running targets. Progress uses all
          recorded runs in each period.
        </p>
      </div>
      <div className="distance-goals__grid">
        {DISTANCE_GOAL_KINDS.map((definition) => (
          <DistanceGoalCard
            key={definition.id}
            kind={definition.id}
            label={definition.label}
            unitHint={definition.unitHint}
            active={active}
          />
        ))}
      </div>
    </section>
  );
}
