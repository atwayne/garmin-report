"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  DEFAULT_COACH_ANALYSE_OPTIONS,
  type CoachAnalyseContextOptions,
} from "@/lib/planTypes";

type CoachAnalyseProps = {
  activityId: number;
};

/** Prefer a readable local timestamp when the saved ISO string parses */
function formatSavedAt(savedAt: string): string {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return savedAt;
  return date.toLocaleString();
}

type AnalyseState =
  | { status: "checking" }
  | { status: "idle" }
  | { status: "loading" }
  | { status: "saving"; analysis: string; model: string }
  | { status: "error"; message: string; canAnalyse: boolean }
  | {
      status: "unsaved";
      analysis: string;
      model: string;
      saveError?: string;
    }
  | {
      status: "saved";
      analysis: string;
      model: string | null;
      savedAt: string | null;
    };

/**
 * Analyse button + coach write-up panel for the activity detail page.
 * Loads a saved markdown from garmin-data/coach when present; otherwise
 * offers Analyse + Save. Body starts collapsed; expand to read the write-up.
 * The API key stays server-side.
 */
export function CoachAnalyse({ activityId }: CoachAnalyseProps) {
  const [state, setState] = useState<AnalyseState>({ status: "checking" });
  // Optional Garmin / plan context sent with Analyse
  const [contextOptions, setContextOptions] =
    useState<CoachAnalyseContextOptions>(DEFAULT_COACH_ANALYSE_OPTIONS);
  /** Panel body is folded on first load per issue #8 */
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSaved() {
      setState({ status: "checking" });
      setExpanded(false);

      try {
        const response = await fetch(`/api/activities/${activityId}/analyse`);
        const data = (await response.json()) as {
          exists?: boolean;
          analysis?: string;
          model?: string | null;
          savedAt?: string | null;
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load coach analysis");
        }

        if (cancelled) return;

        if (data.exists && data.analysis?.trim()) {
          setState({
            status: "saved",
            analysis: data.analysis.trim(),
            model: data.model ?? null,
            savedAt: data.savedAt ?? null,
          });
          return;
        }

        setState({ status: "idle" });
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Failed to load coach analysis";
        // Still allow a fresh Analyse attempt if the lookup failed
        setState({ status: "error", message, canAnalyse: true });
      }
    }

    void loadSaved();
    return () => {
      cancelled = true;
    };
  }, [activityId]);

  async function handleAnalyse() {
    // Expand so progress and the eventual write-up are visible
    setExpanded(true);
    setState({ status: "loading" });

    try {
      const response = await fetch(`/api/activities/${activityId}/analyse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          includeHealth: contextOptions.includeHealth,
          includeWorkouts: contextOptions.includeWorkouts,
          includePlan: contextOptions.includePlan,
        }),
      });
      const data = (await response.json()) as {
        analysis?: string;
        model?: string;
        savedAt?: string | null;
        error?: string;
      };

      if (response.status === 409 && data.analysis?.trim()) {
        // Another save appeared; treat as the canonical stored write-up
        setState({
          status: "saved",
          analysis: data.analysis.trim(),
          model: data.model ?? null,
          savedAt: data.savedAt ?? null,
        });
        return;
      }

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to analyse workout");
      }

      if (!data.analysis?.trim()) {
        throw new Error("Coach response was empty");
      }

      setState({
        status: "unsaved",
        analysis: data.analysis.trim(),
        model: data.model ?? "deepseek",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to analyse workout";
      setState({ status: "error", message, canAnalyse: true });
    }
  }

  async function handleSave(analysis: string, model: string) {
    setState({ status: "saving", analysis, model });

    try {
      const response = await fetch(`/api/activities/${activityId}/analyse`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ analysis, model }),
      });
      const data = (await response.json()) as {
        analysis?: string;
        model?: string | null;
        savedAt?: string | null;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save coach analysis");
      }

      setState({
        status: "saved",
        analysis: (data.analysis ?? analysis).trim(),
        model: data.model ?? model,
        savedAt: data.savedAt ?? null,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save coach analysis";
      // Keep the unsaved write-up so Save can be retried
      setState({
        status: "unsaved",
        analysis,
        model,
        saveError: message,
      });
    }
  }

  const showAnalyse =
    state.status === "idle" ||
    (state.status === "error" && state.canAnalyse);

  const showContextOptions =
    showAnalyse || state.status === "loading";

  const analysisText =
    state.status === "unsaved" ||
    state.status === "saved" ||
    state.status === "saving"
      ? state.analysis
      : null;

  const modelLabel =
    state.status === "unsaved" ||
    state.status === "saving" ||
    state.status === "saved"
      ? state.model
      : null;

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
              onClick={() => void handleSave(state.analysis, state.model)}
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
            <span className="coach-panel__saved-badge">Saved</span>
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
              Send this workout&apos;s metrics to DeepSeek for coach feedback on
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

          {state.status === "unsaved" && state.saveError ? (
            <p className="error">{state.saveError}</p>
          ) : null}

          {analysisText ? (
            <div className="coach-response">
              <p className="coach-response__meta muted">
                {state.status === "saved"
                  ? "Saved analysis"
                  : "Unsaved analysis"}
                {modelLabel ? ` · via ${modelLabel}` : ""}
                {state.status === "saved" && state.savedAt
                  ? ` · ${formatSavedAt(state.savedAt)}`
                  : ""}
              </p>
              {/* DeepSeek returns Markdown; render headings/lists/emphasis properly */}
              <div className="coach-response__body">
                <ReactMarkdown>{analysisText}</ReactMarkdown>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
