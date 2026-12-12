"use client";

import { useEffect, useId, useRef, useState } from "react";
import { formatPlanLinkOptionLabel } from "@/lib/format";
import type { PlanDayWorkout } from "@/lib/planTypes";

type WorkoutPlanLinkProps = {
  activityId: number;
};

type PlanLinkState =
  | { status: "loading" }
  | {
      status: "ready";
      today: string;
      plannedDate: string | null;
      plan: PlanDayWorkout | null;
      options: PlanDayWorkout[];
    }
  | {
      status: "error";
      message: string;
      today: string;
      plannedDate: string | null;
      plan: PlanDayWorkout | null;
      options: PlanDayWorkout[];
    };

type DialogState = {
  open: boolean;
  draftDate: string | null;
  saving: boolean;
  error: string | null;
};

/** Sentinel radio value for the "No plan" clear option */
const NO_PLAN_VALUE = "";

/**
 * Scheduled-plan association on the activity detail page.
 * Icon button opens a selector; the linked plan renders below and feeds coach LLM context.
 */
export function WorkoutPlanLink({ activityId }: WorkoutPlanLinkProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<PlanLinkState>({ status: "loading" });
  const [dialog, setDialog] = useState<DialogState>({
    open: false,
    draftDate: null,
    saving: false,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setState({ status: "loading" });

      try {
        const response = await fetch(`/api/activities/${activityId}/plan`);
        const data = (await response.json()) as {
          today?: string;
          plannedDate?: string | null;
          plan?: PlanDayWorkout | null;
          options?: PlanDayWorkout[];
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load scheduled plan link");
        }

        if (cancelled) return;

        setState({
          status: "ready",
          today: data.today ?? "",
          plannedDate: data.plannedDate ?? null,
          plan: data.plan ?? null,
          options: data.options ?? [],
        });
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : "Failed to load scheduled plan link";
        setState({
          status: "error",
          message,
          today: "",
          plannedDate: null,
          plan: null,
          options: [],
        });
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [activityId]);

  // Escape closes the selector; lock body scroll while open
  useEffect(() => {
    if (!dialog.open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDialog((prev) => ({ ...prev, open: false, error: null }));
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [dialog.open]);

  function openSelector() {
    if (state.status === "loading") return;
    setDialog({
      open: true,
      draftDate: state.plannedDate,
      saving: false,
      error: null,
    });
  }

  function closeSelector() {
    if (dialog.saving) return;
    setDialog((prev) => ({ ...prev, open: false, error: null }));
  }

  async function handleSave() {
    if (state.status === "loading" || dialog.saving) return;

    setDialog((prev) => ({ ...prev, saving: true, error: null }));

    try {
      const response = await fetch(`/api/activities/${activityId}/plan`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plannedDate: dialog.draftDate }),
      });
      const data = (await response.json()) as {
        today?: string;
        plannedDate?: string | null;
        plan?: PlanDayWorkout | null;
        options?: PlanDayWorkout[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save scheduled plan link");
      }

      setState({
        status: "ready",
        today: data.today ?? state.today,
        plannedDate: data.plannedDate ?? null,
        plan: data.plan ?? null,
        options: data.options ?? state.options,
      });
      setDialog({
        open: false,
        draftDate: data.plannedDate ?? null,
        saving: false,
        error: null,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to save scheduled plan link";
      setDialog((prev) => ({ ...prev, saving: false, error: message }));
    }
  }

  const today = state.status === "loading" ? "" : state.today;
  const plannedDate = state.status === "loading" ? null : state.plannedDate;
  const plan = state.status === "loading" ? null : state.plan;
  const options = state.status === "loading" ? [] : state.options;
  const dirty = dialog.draftDate !== plannedDate;

  // Stale link outside the selectable window still needs a visible radio
  const draftOutsideOptions =
    dialog.draftDate != null &&
    !options.some((day) => day.date === dialog.draftDate);

  return (
    <>
      <section className="panel workout-plan-link-panel">
        <div className="splits-header">
          <h3 className="splits-title">Scheduled plan</h3>
          <div className="workout-plan-link__actions">
            {plannedDate && !dirty ? (
              <span className="coach-panel__saved-badge">Linked</span>
            ) : null}
            <button
              type="button"
              className="plan-module__settings-btn"
              aria-label="Associate scheduled plan"
              title="Associate scheduled plan"
              aria-haspopup="dialog"
              aria-expanded={dialog.open}
              onClick={openSelector}
              disabled={state.status === "loading"}
            >
              {/* Calendar / link glyph for the association selector */}
              <svg
                width="18"
                height="18"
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
                  d="M3 9h18M8 3v4M16 3v4"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <path
                  d="M8 14h3M13 14h3M8 17h8"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </div>

        {state.status === "loading" ? (
          <p className="muted">Loading scheduled plan…</p>
        ) : null}

        {state.status === "error" && !plan ? (
          <p className="error">{state.message}</p>
        ) : null}

        {state.status !== "loading" && plan ? (
          <div className="plan-days__item workout-plan-link__day">
            <div className="plan-days__when">
              <span className="plan-days__date">{plan.date}</span>
              <span className="plan-days__dow muted">{plan.dayOfWeek}</span>
              <span
                className={`plan-days__type plan-days__type--${plan.type.toLowerCase()}`}
              >
                {plan.type}
              </span>
            </div>
            <div className="plan-days__title">{plan.title}</div>
            <div className="plan-days__description">{plan.description}</div>
            {plan.distanceKm != null ? (
              <div className="plan-days__extra muted">{plan.distanceKm} km</div>
            ) : null}
            {plan.notes ? (
              <div className="plan-days__notes muted">{plan.notes}</div>
            ) : null}
          </div>
        ) : null}

        {state.status !== "loading" && !plan ? (
          <p className="muted">
            {plannedDate
              ? `Linked to ${plannedDate}, but that plan day is no longer available.`
              : "No plan associated. Use the calendar button to link a scheduled session."}
          </p>
        ) : null}

        {state.status !== "loading" ? (
          <p className="workout-plan-link__hint muted">
            Linked plans are included when you request coach analysis for this
            workout.
          </p>
        ) : null}
      </section>

      {dialog.open ? (
        <div
          className="plan-settings-overlay"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeSelector();
          }}
        >
          <div
            className="plan-settings"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="plan-settings__header">
              <h3 id={titleId} className="plan-settings__title">
                Associate scheduled plan
              </h3>
              <button
                ref={closeRef}
                type="button"
                className="plan-settings__close"
                onClick={closeSelector}
                disabled={dialog.saving}
              >
                Close
              </button>
            </div>

            <div className="plan-settings__body">
              <fieldset className="plan-settings__fieldset">
                <legend className="plan-settings__legend">
                  Plans in the next few days
                </legend>
                <p className="plan-settings__hint muted">
                  Choose a plan from yesterday through the next three days, or
                  clear the association.
                </p>

                <div className="workout-plan-link__options" role="radiogroup">
                  <label className="filter-check workout-plan-link__option">
                    <input
                      type="radio"
                      name="workout-plan-link"
                      value={NO_PLAN_VALUE}
                      // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                      suppressHydrationWarning
                      checked={dialog.draftDate == null}
                      disabled={dialog.saving}
                      onChange={() =>
                        setDialog((prev) => ({
                          ...prev,
                          draftDate: null,
                          error: null,
                        }))
                      }
                    />
                    No plan
                  </label>

                  {/* Keep a stale selection visible so the athlete can clear or replace it */}
                  {draftOutsideOptions && dialog.draftDate ? (
                    <label className="filter-check workout-plan-link__option">
                      <input
                        type="radio"
                        name="workout-plan-link"
                        value={dialog.draftDate}
                        // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                        suppressHydrationWarning
                        checked
                        disabled={dialog.saving}
                        onChange={() => undefined}
                      />
                      {formatPlanLinkOptionLabel(
                        plan?.title ?? "Current link",
                        dialog.draftDate,
                        today,
                      )}{" "}
                      <span className="muted">(outside window)</span>
                    </label>
                  ) : null}

                  {options.map((day) => {
                    const label = formatPlanLinkOptionLabel(
                      day.title,
                      day.date,
                      today,
                    );
                    return (
                      <label
                        key={day.date}
                        className="filter-check workout-plan-link__option"
                      >
                        <input
                          type="radio"
                          name="workout-plan-link"
                          value={day.date}
                          // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                          suppressHydrationWarning
                          checked={dialog.draftDate === day.date}
                          disabled={dialog.saving}
                          onChange={() =>
                            setDialog((prev) => ({
                              ...prev,
                              draftDate: day.date,
                              error: null,
                            }))
                          }
                        />
                        {label}
                      </label>
                    );
                  })}
                </div>

                {options.length === 0 ? (
                  <p className="muted">
                    No scheduled plans in this window. Build or refresh the plan
                    module first.
                  </p>
                ) : null}
              </fieldset>

              {dialog.error ? <p className="error">{dialog.error}</p> : null}
            </div>

            <div className="plan-settings__footer">
              <button
                type="button"
                className="btn btn--active"
                disabled={dialog.saving || !dirty}
                onClick={() => void handleSave()}
              >
                {dialog.saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
