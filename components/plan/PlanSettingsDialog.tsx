"use client";

import { useEffect, useId, useRef } from "react";
import {
  EMPTY_PLAN_PREFERENCES,
  WEEKDAYS,
  WEEKDAY_LABELS,
  type PlanPreferences,
  type Weekday,
} from "@/lib/planTypes";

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
  /** Keep Escape/backdrop close current without re-binding every parent render */
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Escape closes the settings popup and locks body scroll while open
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };

    window.addEventListener("keydown", onKeyDown);
    settingsCloseRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="plan-settings-overlay"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="plan-settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby={settingsTitleId}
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
      </div>
    </div>
  );
}

/** Seed draft prefs from saved preferences (used when opening the dialog) */
export function buildPlanPreferencesDraft(
  preferences: PlanPreferences,
): PlanPreferences {
  return {
    ...EMPTY_PLAN_PREFERENCES,
    ...preferences,
    trainingDays: [...preferences.trainingDays],
    agentInstruction:
      preferences.agentInstruction?.trim() ||
      EMPTY_PLAN_PREFERENCES.agentInstruction,
  };
}
