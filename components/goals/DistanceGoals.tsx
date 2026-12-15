"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { EditIcon } from "@/components/ui/icons";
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

type DistanceGoalSectionProps = {
  kind: DistanceGoalKind;
  label: string;
  /** When false, skip focus/interval refreshes (inactive home tab) */
  active: boolean;
};

/**
 * One Goals-module subsection for a weekly or monthly distance target.
 * Period navigation and targets are independent of Workouts filters.
 */
export function DistanceGoalSection({
  kind,
  label,
  active,
}: DistanceGoalSectionProps) {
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

  // Refresh actual distance while the Goals tab is visible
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
  // Cap the bar at 100%; completed goals show a status tag instead of 100%+
  const completed = percent != null && percent >= 100;
  const barWidth =
    percent == null ? 0 : Math.min(100, Math.max(0, Math.round(percent)));

  return (
    <section
      className="panel distance-goal-section"
      aria-labelledby={titleId}
    >
      <div className="distance-goal-section__header">
        <div>
          <h3 id={titleId} className="distance-goal-section__title">
            {label}
          </h3>
          <p className="distance-goal-section__period muted">
            {goal ? periodLabel(goal) : "…"}
            {goal ? (
              <>
                {" · "}
                {goal.start} → {goal.end}
              </>
            ) : null}
          </p>
        </div>
        {/* Edit sits left of period nav with a clear gap between the two controls */}
        <div className="distance-goal-section__controls">
          {goal?.editable && state.draftKm == null ? (
            <button
              type="button"
              className="distance-goal-section__icon-btn"
              aria-label={
                goal.targetDistanceM == null ? "Set goal" : "Edit goal"
              }
              title={goal.targetDistanceM == null ? "Set goal" : "Edit goal"}
              disabled={state.loading}
              onClick={beginEdit}
            >
              <EditIcon />
            </button>
          ) : null}
          <div
            className="distance-goal-section__nav"
            role="group"
            aria-label={label}
          >
            <button
              type="button"
              className="btn distance-goal-section__step"
              aria-label={`Previous ${kind}`}
              disabled={state.loading || state.draftKm != null}
              onClick={() => shiftPeriod(-1)}
            >
              ‹
            </button>
            <button
              type="button"
              className="btn distance-goal-section__step"
              aria-label={`Next ${kind}`}
              disabled={state.loading || state.draftKm != null}
              onClick={() => shiftPeriod(1)}
            >
              ›
            </button>
          </div>
        </div>
      </div>

      <AsyncStatus
        error={state.error}
        errorClassName="distance-goal-section__error"
      />

      {state.loading && !goal ? (
        <AsyncStatus loading loadingText="Loading goal…" />
      ) : goal ? (
        <div className="distance-goal-section__body">
          <p className="distance-goal-section__actual">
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
            <div className="distance-goal-section__progress-row">
              <div
                className="distance-goal-section__progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={barWidth}
                aria-label={
                  completed ? `${label} completed` : `${label} progress`
                }
              >
                <div
                  className="distance-goal-section__progress-bar"
                  style={{ width: `${barWidth}%` }}
                />
                {/* Over-100% is replaced by the Completed status tag below */}
                {!completed && percent != null ? (
                  <span className="distance-goal-section__progress-label">
                    {`${Math.round(percent)}%`}
                  </span>
                ) : null}
              </div>
              {completed ? (
                <span className="distance-goal-section__status">Completed</span>
              ) : null}
            </div>
          ) : null}

          {state.draftKm != null ? (
            <div className="distance-goal-section__edit">
              {/* Text input avoids native number spinners; km unit is implied */}
              <input
                className="distance-goal-section__input"
                type="text"
                // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                suppressHydrationWarning
                inputMode="decimal"
                aria-label="Goal (km)"
                placeholder="km"
                value={state.draftKm}
                disabled={state.saving}
                onChange={(event) =>
                  setState((prev) => ({
                    ...prev,
                    draftKm: event.target.value,
                  }))
                }
              />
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
          ) : !goal.editable ? (
            <p className="muted distance-goal-section__readonly">
              Past period — read only
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

type GoalsModuleProps = {
  /** Whether Goals is the selected home tab (gates section refreshes) */
  active: boolean;
};

/**
 * Home module for training goals. Distance periods are separate sections so
 * future goal types can be added as peer sections without nesting.
 * Collapsed former GoalsModule.tsx wrapper into this file (issue #42).
 */
export function GoalsModule({ active }: GoalsModuleProps) {
  // Page owns `module` in the URL; Goals has no private query keys
  return (
    <div className="goals-module">
      {/* Weekly / monthly distance goals as peer subsections */}
      <div className="goals-module__sections">
        {DISTANCE_GOAL_KINDS.map((definition) => (
          <DistanceGoalSection
            key={definition.id}
            kind={definition.id}
            label={definition.label}
            active={active}
          />
        ))}
      </div>
    </div>
  );
}
