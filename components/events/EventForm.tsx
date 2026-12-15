"use client";

import { useId, type Dispatch, type SetStateAction } from "react";
import {
  DISTANCE_PRESETS,
  formatEventDistanceKm,
  type EventGoalType,
  type RaceEventInput,
} from "@/lib/eventTypes";
import type { RaceEventsBusy } from "./useRaceEvents";

/** Convert stored H:MM:SS into HH:MM:SS for <input type="time" step="1"> */
function toTimeInputValue(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (!match) return trimmed;
  return `${match[1].padStart(2, "0")}:${match[2]}:${match[3]}`;
}

type EventFormProps = {
  /** true when editing an existing event; false when creating */
  isEditing: boolean;
  /** Plan-target events lock date and distance */
  locksPlanTarget: boolean;
  draft: RaceEventInput;
  setDraft: Dispatch<SetStateAction<RaceEventInput>>;
  /** Which distance preset chip is selected; "custom" when typing freely */
  distanceMode: string;
  onSelectDistancePreset: (presetId: string, km: number) => void;
  onSelectCustomDistance: () => void;
  busy: RaceEventsBusy;
  /** Whether the draft passes save validation */
  draftReady: boolean;
  onSave: () => void;
  onCancel: () => void;
};

/** Create / edit form for a race event */
export function EventForm({
  isEditing,
  locksPlanTarget,
  draft,
  setDraft,
  distanceMode,
  onSelectDistancePreset,
  onSelectCustomDistance,
  busy,
  draftReady,
  onSave,
  onCancel,
}: EventFormProps) {
  const formTitleId = useId();

  return (
    <div className="events-form" role="form" aria-labelledby={formTitleId}>
      <h3 id={formTitleId} className="events-form__title">
        {isEditing ? "Edit event" : "New event"}
      </h3>
      {locksPlanTarget ? (
        <p className="events-form__lock muted">
          This event is the plan target — date and distance are locked. You
          can still update the name and target time.
        </p>
      ) : null}

      <label className="events-form__field">
        <span className="events-form__label">Name</span>
        <input
          className="events-form__input"
          type="text"
          // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
          suppressHydrationWarning
          placeholder="Wuxi Marathon"
          value={draft.name}
          onChange={(event) =>
            setDraft((prev) => ({ ...prev, name: event.target.value }))
          }
        />
      </label>

      <label className="events-form__field">
        <span className="events-form__label">Date</span>
        <input
          className="events-form__input events-form__input--date"
          type="date"
          // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
          suppressHydrationWarning
          value={draft.eventDate}
          disabled={locksPlanTarget}
          onChange={(event) =>
            setDraft((prev) => ({
              ...prev,
              eventDate: event.target.value,
            }))
          }
        />
      </label>

      <div className="events-form__field">
        <span className="events-form__label">Distance</span>
        <div className="events-form__presets" role="group" aria-label="Distance presets">
          {DISTANCE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={
                distanceMode === preset.id
                  ? "events-form__preset events-form__preset--active"
                  : "events-form__preset"
              }
              disabled={locksPlanTarget}
              onClick={() => onSelectDistancePreset(preset.id, preset.km)}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            className={
              distanceMode === "custom"
                ? "events-form__preset events-form__preset--active"
                : "events-form__preset"
            }
            disabled={locksPlanTarget}
            onClick={onSelectCustomDistance}
          >
            Custom
          </button>
        </div>
        {distanceMode === "custom" ? (
          <label className="events-form__custom-distance">
            <span className="events-form__label">Custom (km)</span>
            <input
              className="events-form__input events-form__input--distance"
              type="number"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              min={0.1}
              step={0.1}
              placeholder="km"
              disabled={locksPlanTarget}
              value={Number.isFinite(draft.distanceKm) ? draft.distanceKm : ""}
              onChange={(event) => {
                const value = Number(event.target.value);
                setDraft((prev) => ({
                  ...prev,
                  distanceKm: Number.isFinite(value) ? value : Number.NaN,
                }));
              }}
            />
          </label>
        ) : (
          <p className="events-form__distance-readout muted">
            {formatEventDistanceKm(draft.distanceKm)}
            {DISTANCE_PRESETS.some(
              (preset) => Math.abs(preset.km - draft.distanceKm) < 0.001,
            )
              ? ` · ${draft.distanceKm} km`
              : ""}
          </p>
        )}
      </div>

      <fieldset className="events-form__fieldset">
        <legend className="events-form__label">Goal</legend>
        <label className="events-form__radio">
          <input
            type="radio"
            name="event-goal-type"
            // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
            suppressHydrationWarning
            checked={draft.goalType === "time"}
            onChange={() =>
              setDraft((prev) => ({
                ...prev,
                goalType: "time" satisfies EventGoalType,
                targetTime: prev.targetTime || "",
              }))
            }
          />
          <span>Finish with a target time</span>
        </label>
        {draft.goalType === "time" ? (
          <label className="events-form__field events-form__field--indent">
            <span className="events-form__label">Target time</span>
            <input
              className="events-form__input events-form__input--time"
              type="time"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              step={1}
              value={toTimeInputValue(draft.targetTime)}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  targetTime: event.target.value,
                }))
              }
            />
          </label>
        ) : null}
        <label className="events-form__radio">
          <input
            type="radio"
            name="event-goal-type"
            // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
            suppressHydrationWarning
            checked={draft.goalType === "finish"}
            onChange={() =>
              setDraft((prev) => ({
                ...prev,
                goalType: "finish",
                targetTime: null,
              }))
            }
          />
          <span>Finish (no target time)</span>
        </label>
      </fieldset>

      <div className="events-form__actions">
        <button
          type="button"
          className="btn btn--active"
          disabled={busy !== "idle" || !draftReady}
          onClick={onSave}
        >
          {busy === "saving" ? "Saving…" : "Save event"}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy !== "idle"}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
