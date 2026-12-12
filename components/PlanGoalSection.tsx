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

/**
 * Race goal bar: pick a target event, preview it, or show the linked goal.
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
    <div className="plan-goal">
      {editingGoal ? (
        <div className="plan-goal__edit plan-goal__edit--select">
          <label className="plan-goal__select-label">
            <span className="plan-goal__prefix">Training for</span>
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
            <p className="plan-goal__preview muted">
              {selectedDraftEvent.eventDate}
              {" · "}
              {formatEventDistanceKm(selectedDraftEvent.distanceKm)}
              {" · "}
              {selectedDraftEvent.goalType === "time" &&
              selectedDraftEvent.targetTime
                ? `target ${selectedDraftEvent.targetTime}`
                : "finish"}
            </p>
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
        <div className="plan-goal__view">
          <p className="plan-goal__line">
            Training for <strong>{goal.eventName}</strong>
            {goal.distanceKm != null ? (
              <>
                {" "}
                <strong>({formatEventDistanceKm(goal.distanceKm)})</strong>
              </>
            ) : null}{" "}
            on <strong>{goal.eventDate}</strong>
            {goal.goalType === "finish" || !goal.targetTime.trim() ? (
              <>
                , goal <strong>finish</strong>
              </>
            ) : (
              <>
                , target <strong>{goal.targetTime}</strong>
              </>
            )}
          </p>
          <button
            type="button"
            className="btn"
            onClick={onStartEdit}
            disabled={busy !== "idle"}
          >
            Change event
          </button>
        </div>
      )}
    </div>
  );
}
