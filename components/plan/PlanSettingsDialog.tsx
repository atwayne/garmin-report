"use client";

import { useId, useRef } from "react";
import { Modal } from "@/components/ui/Modal";
import {
  WEEKDAYS,
  WEEKDAY_LABELS,
  type PlanPreferences,
  type Weekday,
} from "@/lib/planTypes";

/** Re-export draft helper so callers can keep importing from this module */
export { buildPlanPreferencesDraft } from "@/lib/planTypes";

/** Busy flags shared with PlanModule action handlers */
type PlanSettingsBusy =
  | "idle"
  | "saving-goal"
  | "saving-prefs"
  | "building"
  | "refreshing"
  | "saving-plan"
  | "exporting";

/** Toggle a weekday in the training-days checklist */
function toggleTrainingDay(
  days: Weekday[],
  day: Weekday,
  checked: boolean,
): Weekday[] {
  if (checked) {
    return WEEKDAYS.filter((weekday) => days.includes(weekday) || weekday === day);
  }
  return days.filter((weekday) => weekday !== day);
}

type PlanSettingsDialogProps = {
  open: boolean;
  draftPrefs: PlanPreferences;
  busy: PlanSettingsBusy;
  /** True when draft prefs pass readiness checks */
  prefsDraftReady: boolean;
  onClose: () => void;
  onDraftPrefsChange: (
    updater: (prev: PlanPreferences) => PlanPreferences,
  ) => void;
  onSave: () => void;
};

/**
 * Workout-preferences dialog: training days, long-run day, mileage, agent notes.
 */
export function PlanSettingsDialog({
  open,
  draftPrefs,
  busy,
  prefsDraftReady,
  onClose,
  onDraftPrefsChange,
  onSave,
}: PlanSettingsDialogProps) {
  const settingsTitleId = useId();
  const settingsCloseRef = useRef<HTMLButtonElement>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={settingsTitleId}
      overlayClassName="plan-settings-overlay"
      panelClassName="plan-settings"
      initialFocusRef={settingsCloseRef}
    >
      <div className="plan-settings__header">
        <h3 id={settingsTitleId} className="plan-settings__title">
          Workout preferences
        </h3>
        <button
          ref={settingsCloseRef}
          type="button"
          className="plan-settings__close"
          onClick={onClose}
        >
          Close
        </button>
      </div>

      <div className="plan-settings__body">
        <fieldset className="plan-settings__fieldset">
          <legend className="plan-settings__legend">Training days</legend>
          <p className="plan-settings__hint muted">
            Checked days are workouts; unchecked days are rest.
          </p>
          <div className="plan-settings__days">
            {WEEKDAYS.map((day) => {
              const checked = draftPrefs.trainingDays.includes(day);
              return (
                <label key={day} className="filter-check">
                  <input
                    type="checkbox"
                    // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                    suppressHydrationWarning
                    checked={checked}
                    onChange={(event) => {
                      const nextDays = toggleTrainingDay(
                        draftPrefs.trainingDays,
                        day,
                        event.target.checked,
                      );
                      onDraftPrefsChange((prev) => ({
                        ...prev,
                        trainingDays: nextDays,
                        // Clear long-run day if it is no longer a training day
                        longRunDay:
                          prev.longRunDay && !nextDays.includes(prev.longRunDay)
                            ? null
                            : prev.longRunDay,
                      }));
                    }}
                  />
                  {WEEKDAY_LABELS[day]}
                </label>
              );
            })}
          </div>
        </fieldset>

        <label className="plan-settings__field">
          <span>Long run day</span>
          <select
            // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
            suppressHydrationWarning
            value={draftPrefs.longRunDay ?? ""}
            onChange={(event) =>
              onDraftPrefsChange((prev) => ({
                ...prev,
                longRunDay: (event.target.value || null) as Weekday | null,
              }))
            }
          >
            <option value="">Select a day</option>
            {draftPrefs.trainingDays.map((day) => (
              <option key={day} value={day}>
                {WEEKDAY_LABELS[day]}
              </option>
            ))}
          </select>
        </label>

        <div className="plan-settings__mileage">
          <label className="plan-settings__field">
            <span>Weekly mileage min (km)</span>
            <input
              type="number"
              min={1}
              step={1}
              placeholder="90"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              value={draftPrefs.weeklyMileageMinKm ?? ""}
              onChange={(event) =>
                onDraftPrefsChange((prev) => ({
                  ...prev,
                  weeklyMileageMinKm: event.target.value
                    ? Number(event.target.value)
                    : null,
                }))
              }
            />
          </label>
          <label className="plan-settings__field">
            <span>Weekly mileage max (km)</span>
            <input
              type="number"
              min={1}
              step={1}
              placeholder="100"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              value={draftPrefs.weeklyMileageMaxKm ?? ""}
              onChange={(event) =>
                onDraftPrefsChange((prev) => ({
                  ...prev,
                  weeklyMileageMaxKm: event.target.value
                    ? Number(event.target.value)
                    : null,
                }))
              }
            />
          </label>
        </div>

        {/* Free-form principles injected into the plan agent system prompt */}
        <label className="plan-settings__field plan-settings__field--instruction">
          <span>Agent instruction</span>
          <p className="plan-settings__hint muted">
            Coaching principles for plan build and refresh. Leave blank to
            restore the default.
          </p>
          <textarea
            rows={12}
            // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
            suppressHydrationWarning
            value={draftPrefs.agentInstruction}
            onChange={(event) =>
              onDraftPrefsChange((prev) => ({
                ...prev,
                agentInstruction: event.target.value,
              }))
            }
          />
        </label>
      </div>

      <div className="plan-settings__footer">
        <button
          type="button"
          className="btn btn--active"
          disabled={busy !== "idle" || !prefsDraftReady}
          onClick={onSave}
        >
          {busy === "saving-prefs" ? "Saving…" : "Save preferences"}
        </button>
      </div>
    </Modal>
  );
}

