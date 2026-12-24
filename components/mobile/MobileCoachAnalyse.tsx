"use client";

import { Markdown } from "@/components/ui/Markdown";
import { formatSavedAt } from "@/lib/format";
import { useCoachAnalysis } from "@/lib/useCoachAnalysis";

type MobileCoachAnalyseProps = {
  activityId: number;
};

/**
 * Phone-first coach analysis panel.
 * Starts expanded so a post-run check can read feedback without extra taps.
 */
export function MobileCoachAnalyse({ activityId }: MobileCoachAnalyseProps) {
  const {
    state,
    contextOptions,
    setContextOptions,
    analyse,
    save,
    showAnalyse,
    showContextOptions,
    analysisText,
    modelLabel,
  } = useCoachAnalysis(activityId);

  return (
    <section className="mobile-card mobile-coach" aria-labelledby="mobile-coach-title">
      <div className="mobile-coach__header">
        <h2 id="mobile-coach-title" className="mobile-card__title">
          Coach analysis
        </h2>
        {state.status === "saved" ? (
          <span className="mobile-coach__badge">Saved</span>
        ) : null}
      </div>

      {state.status === "checking" ? (
        <p className="muted">Checking for a saved coach analysis…</p>
      ) : null}

      {state.status === "idle" ? (
        <p className="muted">
          Get coach feedback on pacing, effort, and next steps for this run.
        </p>
      ) : null}

      {/* Optional context attached before sending to the LLM */}
      {showContextOptions ? (
        <fieldset
          className="mobile-coach__context"
          disabled={state.status === "loading"}
        >
          <legend>Include before sending</legend>
          <label className="mobile-check">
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
          <label className="mobile-check">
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
          <label className="mobile-check">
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
        </fieldset>
      ) : null}

      <div className="mobile-coach__actions">
        {showAnalyse ? (
          <button
            type="button"
            className="mobile-btn mobile-btn--primary"
            onClick={() => void analyse()}
          >
            Analyse
          </button>
        ) : null}

        {state.status === "loading" ? (
          <button type="button" className="mobile-btn mobile-btn--primary" disabled>
            Analysing…
          </button>
        ) : null}

        {state.status === "unsaved" ? (
          <button
            type="button"
            className="mobile-btn mobile-btn--primary"
            onClick={() =>
              void save(state.analysis, state.model, state.overwrite)
            }
          >
            Save analysis
          </button>
        ) : null}

        {state.status === "saving" ? (
          <button type="button" className="mobile-btn mobile-btn--primary" disabled>
            Saving…
          </button>
        ) : null}
      </div>

      {state.status === "loading" ? (
        <p className="muted">Asking the coach…</p>
      ) : null}

      {state.status === "error" ? (
        <p className="error">{state.message}</p>
      ) : null}

      {state.status === "unsaved" && state.saveError ? (
        <p className="error">{state.saveError}</p>
      ) : null}

      {analysisText ? (
        <div className="mobile-coach__response">
          <p className="mobile-coach__meta muted">
            {state.status === "saved" ? "Saved analysis" : "Unsaved analysis"}
            {modelLabel ? ` · via ${modelLabel}` : ""}
            {state.status === "saved" && state.savedAt
              ? ` · ${formatSavedAt(state.savedAt)}`
              : ""}
          </p>
          {/* Coach model returns Markdown; render headings/lists/emphasis properly */}
          <Markdown
            source={analysisText}
            className="coach-response__body mobile-coach__body"
          />
        </div>
      ) : null}
    </section>
  );
}
