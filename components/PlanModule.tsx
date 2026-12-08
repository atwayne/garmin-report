"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  EMPTY_PLAN_GOAL,
  EMPTY_PLAN_PREFERENCES,
  WEEKDAYS,
  WEEKDAY_LABELS,
  isPlanGoalReady,
  isPlanPreferencesReady,
  isPlanReadyToBuild,
  type PlanGoal,
  type PlanMessage,
  type PlanPreferences,
  type StructuredTrainingPlan,
  type Weekday,
} from "@/lib/planTypes";

/** API payload shape for GET /api/plan */
type PlanApiState = {
  goal: PlanGoal;
  preferences: PlanPreferences;
  plan: StructuredTrainingPlan | null;
  model: string | null;
  updatedAt: string | null;
  messages: PlanMessage[];
  error?: string;
};

/** Prefer a readable local timestamp when the saved ISO string parses */
function formatSavedAt(savedAt: string): string {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return savedAt;
  return date.toLocaleString();
}

/** Normalize HTML time (HH:MM or HH:MM:SS) into H:MM:SS for storage */
function normalizeTargetTime(value: string): string {
  const trimmed = value.trim();
  if (/^\d{1,2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  return trimmed;
}

/** Convert stored H:MM:SS into HH:MM:SS for <input type="time" step="1"> */
function toTimeInputValue(value: string): string {
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (!match) return trimmed;
  return `${match[1].padStart(2, "0")}:${match[2]}:${match[3]}`;
}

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

/**
 * Coach / training plan module: goal bar, preferences popup, chat refine,
 * and structured plan display backed by SQLite + DeepSeek.
 */
export function PlanModule() {
  const [loading, setLoading] = useState(true);
  const [goal, setGoal] = useState<PlanGoal>({ ...EMPTY_PLAN_GOAL });
  const [preferences, setPreferences] = useState<PlanPreferences>({
    ...EMPTY_PLAN_PREFERENCES,
    trainingDays: [],
  });
  const [plan, setPlan] = useState<StructuredTrainingPlan | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [messages, setMessages] = useState<PlanMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [editingGoal, setEditingGoal] = useState(false);
  const [draftGoal, setDraftGoal] = useState<PlanGoal>({ ...EMPTY_PLAN_GOAL });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftPrefs, setDraftPrefs] = useState<PlanPreferences>({
    ...EMPTY_PLAN_PREFERENCES,
    trainingDays: [],
  });
  const [busy, setBusy] = useState<"idle" | "saving-goal" | "saving-prefs" | "building" | "saving-plan">("idle");
  const [error, setError] = useState<string | null>(null);
  const [unsavedPlan, setUnsavedPlan] = useState(false);
  /** True after a structured plan has been written to SQLite at least once */
  const [planPersisted, setPlanPersisted] = useState(false);

  const settingsTitleId = useId();
  const chatEndRef = useRef<HTMLDivElement>(null);
  const settingsCloseRef = useRef<HTMLButtonElement>(null);

  /** Apply a full API payload into local UI state */
  function applyApiState(
    data: PlanApiState,
    options?: {
      markUnsaved?: boolean;
      markPersisted?: boolean;
      /** Keep the on-screen draft plan when goal/prefs saves return older JSON */
      preserveLocalPlan?: boolean;
    },
  ) {
    setGoal(data.goal);
    setPreferences(data.preferences);
    if (!options?.preserveLocalPlan) {
      setPlan(data.plan);
      setModel(data.model);
    }
    setUpdatedAt(data.updatedAt);
    setMessages(data.messages ?? []);
    setUnsavedPlan(options?.markUnsaved ?? false);
    if (options?.markPersisted != null) {
      setPlanPersisted(options.markPersisted);
    } else if (!options?.markUnsaved && data.plan) {
      // A non-draft payload that includes a plan came from storage
      setPlanPersisted(true);
    }
  }

  // Load any existing plan from SQLite on mount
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
        applyApiState(data, { markPersisted: data.plan != null });
        // Open goal editor when nothing is saved yet so the form is obvious
        if (!isPlanGoalReady(data.goal)) {
          setEditingGoal(true);
          setDraftGoal(data.goal);
        }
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

  // Keep the chat scroller pinned to the latest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, busy]);

  // Escape closes the settings popup and locks body scroll while open
  useEffect(() => {
    if (!settingsOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };

    window.addEventListener("keydown", onKeyDown);
    settingsCloseRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);

  async function handleSaveGoal() {
    setBusy("saving-goal");
    setError(null);
    try {
      const payload: PlanGoal = {
        eventName: draftGoal.eventName.trim(),
        eventDate: draftGoal.eventDate.trim(),
        targetTime: normalizeTargetTime(draftGoal.targetTime),
      };
      const response = await fetch("/api/plan/goal", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as PlanApiState;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save goal");
      }
      applyApiState(data, {
        markUnsaved: unsavedPlan,
        preserveLocalPlan: unsavedPlan,
      });
      setEditingGoal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save goal");
    } finally {
      setBusy("idle");
    }
  }

  async function handleSavePreferences() {
    setBusy("saving-prefs");
    setError(null);
    try {
      const response = await fetch("/api/plan/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftPrefs),
      });
      const data = (await response.json()) as PlanApiState;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save preferences");
      }
      applyApiState(data, {
        markUnsaved: unsavedPlan,
        preserveLocalPlan: unsavedPlan,
      });
      setSettingsOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save preferences");
    } finally {
      setBusy("idle");
    }
  }

  async function handleBuildOrRefine() {
    setBusy("building");
    setError(null);
    const message = chatInput.trim();
    try {
      // Generate without writing plan_json so Save / Update stays explicit
      const response = await fetch("/api/plan/build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message || undefined,
          save: false,
        }),
      });
      const data = (await response.json()) as PlanApiState;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to build plan");
      }
      applyApiState(data, { markUnsaved: true });
      setChatInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to build plan");
    } finally {
      setBusy("idle");
    }
  }

  async function handleSavePlan() {
    if (!plan) return;
    setBusy("saving-plan");
    setError(null);
    try {
      const response = await fetch("/api/plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, model }),
      });
      const data = (await response.json()) as PlanApiState;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save plan");
      }
      applyApiState(data, { markUnsaved: false, markPersisted: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save plan");
    } finally {
      setBusy("idle");
    }
  }

  function openSettings() {
    setDraftPrefs({
      ...preferences,
      trainingDays: [...preferences.trainingDays],
    });
    setSettingsOpen(true);
  }

  function startEditGoal() {
    setDraftGoal({ ...goal });
    setEditingGoal(true);
  }

  const readyToBuild = isPlanReadyToBuild(goal, preferences);
  const building = busy === "building";
  const prefsDraftReady = isPlanPreferencesReady(draftPrefs);
  const goalDraftReady = isPlanGoalReady({
    ...draftGoal,
    targetTime: normalizeTargetTime(draftGoal.targetTime),
  });

  if (loading) {
    return (
      <section
        className="panel plan-module"
        aria-labelledby="home-module-tab-plan"
      >
        <p className="muted">Loading training plan…</p>
      </section>
    );
  }

  return (
    <section
      className="panel plan-module"
      aria-labelledby="home-module-tab-plan"
    >
      <div className="plan-module__header">
        <div>
          <h2 className="plan-module__title">Plan</h2>
          <p className="plan-module__copy muted">
            Set a race goal and preferences, then build a structured coach plan
            you can refine with feedback.
          </p>
        </div>
        <button
          type="button"
          className="plan-module__settings-btn"
          aria-label="Workout preferences"
          title="Workout preferences"
          onClick={openSettings}
        >
          {/* Inline gear icon avoids an extra dependency */}
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
              stroke="currentColor"
              strokeWidth="1.75"
            />
            <path
              d="M19.4 13.5a7.8 7.8 0 0 0 .1-1.5 7.8 7.8 0 0 0-.1-1.5l2-1.6-1.9-3.3-2.4 1a7.4 7.4 0 0 0-2.6-1.5l-.4-2.6H9.9l-.4 2.6a7.4 7.4 0 0 0-2.6 1.5l-2.4-1-1.9 3.3 2 1.6a7.8 7.8 0 0 0-.1 1.5 7.8 7.8 0 0 0 .1 1.5l-2 1.6 1.9 3.3 2.4-1a7.4 7.4 0 0 0 2.6 1.5l.4 2.6h4.2l.4-2.6a7.4 7.4 0 0 0 2.6-1.5l2.4 1 1.9-3.3-2-1.6Z"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {/* Fixed goal line: Training for XXXX on XXXX, target XXX */}
      <div className="plan-goal">
        {editingGoal ? (
          <div className="plan-goal__edit">
            <span className="plan-goal__prefix">Training for</span>
            <input
              className="plan-goal__input plan-goal__input--name"
              type="text"
              placeholder="Wuxi marathon"
              value={draftGoal.eventName}
              onChange={(event) =>
                setDraftGoal((prev) => ({
                  ...prev,
                  eventName: event.target.value,
                }))
              }
              aria-label="Race or event name"
            />
            <span className="plan-goal__prefix">on</span>
            <input
              className="plan-goal__input plan-goal__input--date"
              type="date"
              value={draftGoal.eventDate}
              onChange={(event) =>
                setDraftGoal((prev) => ({
                  ...prev,
                  eventDate: event.target.value,
                }))
              }
              aria-label="Race date"
            />
            <span className="plan-goal__prefix">target</span>
            <input
              className="plan-goal__input plan-goal__input--time"
              type="time"
              step={1}
              value={toTimeInputValue(draftGoal.targetTime)}
              onChange={(event) =>
                setDraftGoal((prev) => ({
                  ...prev,
                  targetTime: event.target.value,
                }))
              }
              aria-label="Target finish time"
            />
            <div className="plan-goal__actions">
              <button
                type="button"
                className="btn btn--active"
                disabled={busy !== "idle" || !goalDraftReady}
                onClick={() => void handleSaveGoal()}
              >
                {busy === "saving-goal" ? "Saving…" : "Save"}
              </button>
              {isPlanGoalReady(goal) ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy !== "idle"}
                  onClick={() => setEditingGoal(false)}
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="plan-goal__view">
            <p className="plan-goal__line">
              Training for <strong>{goal.eventName}</strong> on{" "}
              <strong>{goal.eventDate}</strong>, target{" "}
              <strong>{goal.targetTime}</strong>
            </p>
            <button
              type="button"
              className="btn"
              onClick={startEditGoal}
              disabled={busy !== "idle"}
            >
              Edit
            </button>
          </div>
        )}
      </div>

      {error ? <p className="error plan-module__error">{error}</p> : null}

      {/* Structured plan output */}
      {plan ? (
        <div className="plan-result">
          <div className="plan-result__meta muted">
            {unsavedPlan ? "Unsaved plan" : "Saved plan"}
            {model ? ` · via ${model}` : ""}
            {!unsavedPlan && updatedAt ? ` · ${formatSavedAt(updatedAt)}` : ""}
          </div>

          {plan.summary ? (
            <p className="plan-result__summary">{plan.summary}</p>
          ) : null}

          <div className="plan-result__section">
            <h3 className="plan-result__heading">Phases</h3>
            <ul className="plan-phases">
              {plan.phases.map((phase) => (
                <li key={`${phase.name}-${phase.startDate}`} className="plan-phases__item">
                  <div className="plan-phases__name">{phase.name}</div>
                  <div className="plan-phases__dates muted">
                    {phase.startDate} → {phase.endDate}
                  </div>
                  {phase.focus ? (
                    <div className="plan-phases__focus">{phase.focus}</div>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>

          <div className="plan-result__section">
            <h3 className="plan-result__heading">Upcoming 7 days</h3>
            <ul className="plan-days">
              {plan.upcomingDays.map((day) => (
                <li key={day.date} className="plan-days__item">
                  <div className="plan-days__when">
                    <span className="plan-days__date">{day.date}</span>
                    <span className="plan-days__dow muted">{day.dayOfWeek}</span>
                    <span className={`plan-days__type plan-days__type--${day.type.toLowerCase()}`}>
                      {day.type}
                    </span>
                  </div>
                  <div className="plan-days__title">{day.title}</div>
                  <div className="plan-days__description">{day.description}</div>
                  <div className="plan-days__extra muted">
                    {day.distanceKm != null ? `${day.distanceKm} km` : null}
                    {day.distanceKm != null && day.notes ? " · " : null}
                    {day.notes}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <p className="muted plan-module__empty">
          {readyToBuild
            ? "Goal and preferences are ready — build a plan when you are set."
            : "Save your race goal and open settings to choose training days, long-run day, and weekly mileage."}
        </p>
      )}

      {/* Chat / feedback + build controls */}
      <div className="plan-chat">
        {messages.length > 0 ? (
          <div className="plan-chat__history" aria-live="polite">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`plan-chat__bubble plan-chat__bubble--${message.role}`}
              >
                <div className="plan-chat__role muted">
                  {message.role === "user" ? "You" : "Coach"}
                </div>
                <div className="plan-chat__content">{message.content}</div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
        ) : null}

        <label className="plan-chat__label" htmlFor="plan-chat-input">
          Additional notes or feedback
        </label>
        <div className="plan-chat__composer">
          <textarea
            id="plan-chat-input"
            className="plan-chat__input"
            rows={3}
            placeholder={
              plan
                ? "e.g. Make Tuesday easier and push long run to 28km…"
                : "e.g. I prefer morning workouts and hate track sessions…"
            }
            value={chatInput}
            onChange={(event) => setChatInput(event.target.value)}
            disabled={building}
          />
        </div>

        <div className="plan-chat__actions">
          {readyToBuild ? (
            <button
              type="button"
              className="btn btn--active"
              disabled={busy !== "idle"}
              onClick={() => void handleBuildOrRefine()}
            >
              {building
                ? plan
                  ? "Refining…"
                  : "Building…"
                : plan
                  ? "Refine plan"
                  : "Build plan"}
            </button>
          ) : null}

          {unsavedPlan && plan ? (
            <button
              type="button"
              className="btn btn--active"
              disabled={busy !== "idle"}
              onClick={() => void handleSavePlan()}
            >
              {busy === "saving-plan"
                ? "Saving…"
                : planPersisted
                  ? "Update plan"
                  : "Save plan"}
            </button>
          ) : null}

          {plan && !unsavedPlan ? (
            <span className="plan-chat__saved-badge">Saved in SQLite</span>
          ) : null}
        </div>
      </div>

      {/* Preferences popup */}
      {settingsOpen ? (
        <div
          className="plan-settings-overlay"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSettingsOpen(false);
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
                onClick={() => setSettingsOpen(false)}
              >
                Close
              </button>
            </div>

            <div className="plan-settings__body">
              <fieldset className="plan-settings__fieldset">
                <legend className="plan-settings__legend">
                  Training days
                </legend>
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
                          checked={checked}
                          onChange={(event) => {
                            const nextDays = toggleTrainingDay(
                              draftPrefs.trainingDays,
                              day,
                              event.target.checked,
                            );
                            setDraftPrefs((prev) => ({
                              ...prev,
                              trainingDays: nextDays,
                              // Clear long-run day if it is no longer a training day
                              longRunDay:
                                prev.longRunDay &&
                                !nextDays.includes(prev.longRunDay)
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
                  value={draftPrefs.longRunDay ?? ""}
                  onChange={(event) =>
                    setDraftPrefs((prev) => ({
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
                    value={draftPrefs.weeklyMileageMinKm ?? ""}
                    onChange={(event) =>
                      setDraftPrefs((prev) => ({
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
                    value={draftPrefs.weeklyMileageMaxKm ?? ""}
                    onChange={(event) =>
                      setDraftPrefs((prev) => ({
                        ...prev,
                        weeklyMileageMaxKm: event.target.value
                          ? Number(event.target.value)
                          : null,
                      }))
                    }
                  />
                </label>
              </div>
            </div>

            <div className="plan-settings__footer">
              <button
                type="button"
                className="btn btn--active"
                disabled={busy !== "idle" || !prefsDraftReady}
                onClick={() => void handleSavePreferences()}
              >
                {busy === "saving-prefs" ? "Saving…" : "Save preferences"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
