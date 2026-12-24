"use client";

import { useEffect, useState } from "react";
import { RefreshIcon } from "@/components/ui/icons";
import { Markdown } from "@/components/ui/Markdown";
import { formatSavedAt } from "@/lib/format";
import { useCoachAnalysis } from "@/lib/useCoachAnalysis";

type CoachAnalyseProps = {
  activityId: number;
};

/**
 * Analyse button + coach write-up panel for the activity detail page.
 * Loads a saved markdown from garmin-data/coach when present; otherwise
 * offers Analyse + Save. Body starts collapsed; expand to read the write-up.
 * The API key stays server-side.
 */
export function CoachAnalyse({ activityId }: CoachAnalyseProps) {
  const {
    state,
    contextOptions,
    setContextOptions,
    analyse,
    refresh,
    save,
    showAnalyse,
    showContextOptions,
    analysisText,
    modelLabel,
  } = useCoachAnalysis(activityId);
  /** Panel body is folded on first load per issue #8 */
  const [expanded, setExpanded] = useState(false);

  // Collapse again when switching activities (shared hook reloads on id change)
  useEffect(() => {
    setExpanded(false);
  }, [activityId]);

  async function handleAnalyse() {
    // Expand so progress and the eventual write-up are visible
    setExpanded(true);
    await analyse();
  }

  async function handleRefresh() {
    // Expand so the regenerated write-up is visible
    setExpanded(true);
    await refresh();
  }

  return (
    <section className="panel coach-panel">
      <div className="splits-header">
        <h3 className="splits-title">Coach analysis</h3>
        <div className="coach-panel__actions">
          {showAnalyse ? (
            <button
              type="button"
              className="btn btn--active"
              onClick={() => void handleAnalyse()}
            >
              Analyse
            </button>
          ) : null}

          {state.status === "loading" ? (
            <button type="button" className="btn btn--active" disabled>
              Analysing…
            </button>
          ) : null}

          {state.status === "unsaved" ? (
            <button
              type="button"
              className="btn btn--active"
              onClick={() =>
                void save(state.analysis, state.model, state.overwrite)
              }
            >
              Save
            </button>
          ) : null}

          {state.status === "saving" ? (
            <button type="button" className="btn btn--active" disabled>
              Saving…
            </button>
          ) : null}

          {state.status === "saved" ? (
            <>
              <span className="coach-panel__saved-badge">Saved</span>
              {/* Re-run the coach; the new write-up is unsaved until Save overwrites the old one */}
              <button
                type="button"
                className="coach-panel__refresh-btn"
                aria-label="Refresh coach analysis"
                title="Refresh analysis"
                onClick={() => void handleRefresh()}
              >
                <RefreshIcon />
              </button>
            </>
          ) : null}

          {/* Fold/expand the analysis body; starts collapsed on load */}
          <button
            type="button"
            className="coach-panel__expand-btn"
            aria-expanded={expanded}
            aria-label={
              expanded ? "Collapse coach analysis" : "Expand coach analysis"
            }
            title={expanded ? "Collapse" : "Expand"}
            onClick={() => setExpanded((prev) => !prev)}
          >
            <svg
              className={`coach-panel__expand-icon${
                expanded ? " coach-panel__expand-icon--open" : ""
              }`}
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M6 9l6 6 6-6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="coach-panel__body">
          {state.status === "checking" ? (
            <p className="muted">Checking for a saved coach analysis…</p>
          ) : null}

          {state.status === "idle" ? (
            <p className="muted">
              Send this workout&apos;s metrics to the coach model for feedback on
              pacing, effort, and next steps. Save the result to keep it with
              your FIT files.
            </p>
          ) : null}

          {/* Optional context attached before sending to the LLM */}
          {showContextOptions ? (
            <fieldset
              className="coach-context"
              disabled={state.status === "loading"}
            >
              <legend className="coach-context__legend">
                Include before sending
              </legend>
              <div className="coach-context__options">
                <label className="filter-check">
                  <input
                    type="checkbox"
                    // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                    suppressHydrationWarning
                    checked={contextOptions.includeHealth}
                    onChange={(event) =>
                      setContextOptions((prev) => ({
                        ...prev,
                        includeHealth: event.target.checked,
                      }))
                    }
                  />
                  Health data
                </label>
                <label className="filter-check">
                  <input
                    type="checkbox"
                    // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                    suppressHydrationWarning
                    checked={contextOptions.includeWorkouts}
                    onChange={(event) =>
                      setContextOptions((prev) => ({
                        ...prev,
                        includeWorkouts: event.target.checked,
                      }))
                    }
                  />
                  Previous workouts
                </label>
                <label className="filter-check">
                  <input
                    type="checkbox"
                    // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                    suppressHydrationWarning
                    checked={contextOptions.includePlan}
                    onChange={(event) =>
                      setContextOptions((prev) => ({
                        ...prev,
                        includePlan: event.target.checked,
                      }))
                    }
                  />
                  Plan
                </label>
              </div>
              <p className="coach-context__hint muted">
                Health data (sleep + HRV) and previous workouts cover the last 3
                days. Plan adds that day&apos;s prescription when no scheduled
                plan is linked on this workout. A linked scheduled plan is always
                included.
              </p>
            </fieldset>
          ) : null}

          {state.status === "loading" ? (
            <p className="muted">Asking the coach…</p>
          ) : null}

          {state.status === "error" ? (
            <p className="error">{state.message}</p>
          ) : null}

          {state.status === "saved" && state.refreshError ? (
            <p className="error">{state.refreshError}</p>
          ) : null}

          {state.status === "unsaved" && state.saveError ? (
            <p className="error">{state.saveError}</p>
          ) : null}

          {analysisText ? (
            <div className="coach-response">
              <p className="coach-response__meta muted">
                {state.status === "saved"
                  ? "Saved analysis"
                  : state.status === "unsaved" && state.overwrite
                    ? "Unsaved analysis (Save replaces the previous one)"
                    : "Unsaved analysis"}
                {modelLabel ? ` · via ${modelLabel}` : ""}
                {state.status === "saved" && state.savedAt
                  ? ` · ${formatSavedAt(state.savedAt)}`
                  : ""}
              </p>
              {/* Coach model returns Markdown; render headings/lists/emphasis properly */}
              <Markdown source={analysisText} className="coach-response__body" />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
