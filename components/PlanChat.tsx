"use client";

import { useEffect, useRef } from "react";
import type {
  PlanMessage,
  PlanRefreshContextOptions,
  StructuredTrainingPlan,
} from "@/lib/planTypes";

/** Busy flags shared with PlanModule action handlers */
type PlanChatBusy =
  | "idle"
  | "saving-goal"
  | "saving-prefs"
  | "building"
  | "refreshing"
  | "saving-plan"
  | "exporting";

type PlanChatProps = {
  messages: PlanMessage[];
  chatInput: string;
  plan: StructuredTrainingPlan | null;
  refreshOptions: PlanRefreshContextOptions;
  readyToBuild: boolean;
  busy: PlanChatBusy;
  building: boolean;
  refreshing: boolean;
  unsavedPlan: boolean;
  /** True after a structured plan has been written to SQLite at least once */
  planPersisted: boolean;
  onChatInputChange: (value: string) => void;
  onRefreshOptionsChange: (
    updater: (prev: PlanRefreshContextOptions) => PlanRefreshContextOptions,
  ) => void;
  onBuildOrRefine: () => void;
  onRefreshUpcoming: () => void;
  onSavePlan: () => void;
};

/**
 * Feedback history/input, optional Garmin refresh toggles, and build/save actions.
 */
export function PlanChat({
  messages,
  chatInput,
  plan,
  refreshOptions,
  readyToBuild,
  busy,
  building,
  refreshing,
  unsavedPlan,
  planPersisted,
  onChatInputChange,
  onRefreshOptionsChange,
  onBuildOrRefine,
  onRefreshUpcoming,
  onSavePlan,
}: PlanChatProps) {
  const chatEndRef = useRef<HTMLDivElement>(null);
  const planBusy = building || refreshing;

  // Keep the chat scroller pinned to the latest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, busy]);

  return (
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
          // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
          suppressHydrationWarning
          className="plan-chat__input"
          rows={3}
          placeholder={
            plan
              ? "e.g. Finished tomorrow's quality session early — ease the next hard day…"
              : "e.g. I prefer morning workouts and hate track sessions…"
          }
          value={chatInput}
          onChange={(event) => onChatInputChange(event.target.value)}
          disabled={planBusy}
        />
      </div>

      {/* Light week refresh: optional Garmin context without rewriting phases */}
      {plan ? (
        <fieldset className="plan-refresh">
          <legend className="plan-refresh__legend">
            Refresh upcoming 7 days
          </legend>
          <p className="plan-refresh__hint muted">
            Retune the near-term week from recent training without a big phase
            adjustment. Choose what Garmin history to send to the coach.
          </p>
          <div className="plan-refresh__options">
            <label className="filter-check">
              <input
                type="checkbox"
                // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                suppressHydrationWarning
                checked={refreshOptions.includeWorkouts}
                disabled={planBusy}
                onChange={(event) =>
                  onRefreshOptionsChange((prev) => ({
                    ...prev,
                    includeWorkouts: event.target.checked,
                  }))
                }
              />
              Recorded workouts (last 7 days)
            </label>
            <label className="filter-check">
              <input
                type="checkbox"
                // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                suppressHydrationWarning
                checked={refreshOptions.includeSleep}
                disabled={planBusy}
                onChange={(event) =>
                  onRefreshOptionsChange((prev) => ({
                    ...prev,
                    includeSleep: event.target.checked,
                  }))
                }
              />
              Sleep data
            </label>
            <label className="filter-check">
              <input
                type="checkbox"
                // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                suppressHydrationWarning
                checked={refreshOptions.includeHrv}
                disabled={planBusy}
                onChange={(event) =>
                  onRefreshOptionsChange((prev) => ({
                    ...prev,
                    includeHrv: event.target.checked,
                  }))
                }
              />
              HRV data
            </label>
          </div>
        </fieldset>
      ) : null}

      <div className="plan-chat__actions">
        {readyToBuild ? (
          <button
            type="button"
            className="btn btn--active"
            disabled={busy !== "idle"}
            onClick={onBuildOrRefine}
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

        {readyToBuild && plan ? (
          <button
            type="button"
            className="btn"
            disabled={busy !== "idle"}
            onClick={onRefreshUpcoming}
          >
            {refreshing ? "Refreshing…" : "Refresh upcoming 7 days"}
          </button>
        ) : null}

        {unsavedPlan && plan ? (
          <button
            type="button"
            className="btn btn--active"
            disabled={busy !== "idle"}
            onClick={onSavePlan}
          >
            {busy === "saving-plan"
              ? "Saving…"
              : planPersisted
                ? "Update plan in SQLite"
                : "Save plan to SQLite"}
          </button>
        ) : null}

        {plan && !unsavedPlan ? (
          <span className="plan-chat__saved-badge">Saved in SQLite</span>
        ) : null}
      </div>

      {unsavedPlan && plan ? (
        <p className="plan-chat__save-hint muted">
          Review the refreshed week, then save to write it into SQLite.
        </p>
      ) : null}
    </div>
  );
}
