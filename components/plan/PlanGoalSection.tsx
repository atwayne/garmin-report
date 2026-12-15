"use client";

import {
  formatEventDistanceKm,
  formatEventSummary,
  type RaceEvent,
} from "@/lib/eventTypes";
import { isPlanGoalReady, type PlanGoal } from "@/lib/planTypes";

/** Busy flags that disable goal editing actions */
type PlanGoalBusy =
  | "idle"
  | "saving-goal"
  | "saving-prefs"
  | "building"
  | "refreshing"
  | "saving-plan"
  | "exporting";

type PlanGoalSectionProps = {
  /** Whether the race picker is open */
  editingGoal: boolean;
  /** Saved / linked race goal from plan state */
  goal: PlanGoal;
  /** Events available for the picker */
  events: RaceEvent[];
  eventsLoading: boolean;
  /** Event id selected in the draft picker */
  draftEventId: number | null;
  /** Event matching draftEventId, when present */
  selectedDraftEvent: RaceEvent | null;
  busy: PlanGoalBusy;
  /** True when a draft event is selected and can be saved */
  goalDraftReady: boolean;
  onDraftEventIdChange: (eventId: number | null) => void;
  onSaveGoal: () => void;
  onCancelEdit: () => void;
  onStartEdit: () => void;
};

/** Finish-time label, or "Finish" when the race has no time goal */
function formatGoalTarget(
  goalType: "time" | "finish" | null,
  targetTime: string | null,
): string {
  const time = targetTime?.trim() ?? "";
  if (goalType === "finish" || time.length === 0) return "Finish";
  return time;
}

/**
 * Race goal card. The saved goal uses the same labeled 2×2 grid as the
 * overview so the two cards line up in one row.
 */
export function PlanGoalSection({
  editingGoal,
  goal,
  events,
  eventsLoading,
  draftEventId,
  selectedDraftEvent,
  busy,
  goalDraftReady,
  onDraftEventIdChange,
  onSaveGoal,
  onCancelEdit,
  onStartEdit,
}: PlanGoalSectionProps) {
  return (
    <div className="plan-goal" aria-label="Plan goal">
      {editingGoal ? (
        <div className="plan-goal__edit">
          <label className="plan-goal__field">
            <span className="plan-goal__label">Event</span>
            <select
              className="plan-goal__input plan-goal__input--select"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              value={draftEventId ?? ""}
              disabled={eventsLoading || busy !== "idle"}
              aria-label="Target race event"
              onChange={(event) => {
                const value = event.target.value;
                onDraftEventIdChange(value ? Number(value) : null);
              }}
            >
              <option value="">
                {eventsLoading
                  ? "Loading events…"
                  : events.length === 0
                    ? "No events yet — add one in Events"
                    : "Select a race event…"}
              </option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {formatEventSummary(event)}
                </option>
              ))}
            </select>
          </label>
          {selectedDraftEvent ? (
            <div className="plan-goal__grid">
              <div className="plan-goal__item">
                <span className="plan-goal__label">Date</span>
                <span className="plan-goal__value">
                  {selectedDraftEvent.eventDate}
                </span>
              </div>
              <div className="plan-goal__item">
                <span className="plan-goal__label">Distance</span>
                <span className="plan-goal__value">
                  {formatEventDistanceKm(selectedDraftEvent.distanceKm)}
                </span>
              </div>
              <div className="plan-goal__item">
                <span className="plan-goal__label">Goal</span>
                <span className="plan-goal__value">
                  {formatGoalTarget(
                    selectedDraftEvent.goalType,
                    selectedDraftEvent.targetTime,
                  )}
                </span>
              </div>
            </div>
          ) : null}
          <div className="plan-goal__actions">
            <button
              type="button"
              className="btn btn--active"
              disabled={busy !== "idle" || !goalDraftReady}
              onClick={onSaveGoal}
            >
              {busy === "saving-goal" ? "Saving…" : "Save"}
            </button>
            {isPlanGoalReady(goal) ? (
              <button
                type="button"
                className="btn"
                disabled={busy !== "idle"}
                onClick={onCancelEdit}
              >
                Cancel
              </button>
            ) : null}
          </div>
          {events.length === 0 && !eventsLoading ? (
            <p className="plan-goal__hint muted">
              Create a race in the Events tab, then select it here as your plan
              target.
            </p>
          ) : null}
        </div>
      ) : (
        <>
          {/* Pencil sits in the corner so the four fields stay in a 2×2 grid */}
          <button
            type="button"
            className="plan-goal__edit-btn"
            aria-label="Change event"
            title="Change event"
            onClick={onStartEdit}
            disabled={busy !== "idle"}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 20h9"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              <path
                d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <div className="plan-goal__grid">
            <div className="plan-goal__item">
              <span className="plan-goal__label">Event</span>
              <span className="plan-goal__value">{goal.eventName}</span>
            </div>
            <div className="plan-goal__item plan-goal__item--corner">
              <span className="plan-goal__label">Date</span>
              <span className="plan-goal__value">{goal.eventDate}</span>
            </div>
            <div className="plan-goal__item">
              <span className="plan-goal__label">Distance</span>
              <span className="plan-goal__value">
                {goal.distanceKm != null
                  ? formatEventDistanceKm(goal.distanceKm)
                  : "—"}
              </span>
            </div>
            <div className="plan-goal__item">
              <span className="plan-goal__label">Goal</span>
              <span className="plan-goal__value">
                {formatGoalTarget(goal.goalType, goal.targetTime)}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
