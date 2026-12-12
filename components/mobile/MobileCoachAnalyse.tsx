"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  DEFAULT_COACH_ANALYSE_OPTIONS,
  type CoachAnalyseContextOptions,
} from "@/lib/planTypes";

type MobileCoachAnalyseProps = {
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
 * Phone-first coach analysis panel.
 * Starts expanded so a post-run check can read feedback without extra taps.
 */
export function MobileCoachAnalyse({ activityId }: MobileCoachAnalyseProps) {
  const [state, setState] = useState<AnalyseState>({ status: "checking" });
  // Optional Garmin / plan context sent with Analyse
  const [contextOptions, setContextOptions] =
    useState<CoachAnalyseContextOptions>(DEFAULT_COACH_ANALYSE_OPTIONS);

  useEffect(() => {
    let cancelled = false;

    async function loadSaved() {
      setState({ status: "checking" });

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

  const showContextOptions = showAnalyse || state.status === "loading";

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
            onClick={() => void handleAnalyse()}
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
            onClick={() => void handleSave(state.analysis, state.model)}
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
          {/* DeepSeek returns Markdown; render headings/lists/emphasis properly */}
          <div className="coach-response__body mobile-coach__body">
            <ReactMarkdown>{analysisText}</ReactMarkdown>
          </div>
        </div>
      ) : null}
    </section>
  );
}
