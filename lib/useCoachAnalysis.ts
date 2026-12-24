"use client";

import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  DEFAULT_COACH_ANALYSE_OPTIONS,
  type CoachAnalyseContextOptions,
} from "@/lib/planTypes";

/** Load / analyse / save state machine for coach write-ups */
export type CoachAnalyseState =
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
      /** True when Save should replace an existing saved write-up (after Refresh) */
      overwrite?: boolean;
    }
  | {
      status: "saved";
      analysis: string;
      model: string | null;
      savedAt: string | null;
      /** Set when a Refresh attempt failed; the previous saved write-up is kept */
      refreshError?: string;
    };

type UseCoachAnalysisResult = {
  state: CoachAnalyseState;
  contextOptions: CoachAnalyseContextOptions;
  setContextOptions: Dispatch<SetStateAction<CoachAnalyseContextOptions>>;
  /** POST analyse; expands UI should call this from their own handlers */
  analyse: () => Promise<void>;
  /** Re-run the coach on a saved write-up; Save then overwrites the old one */
  refresh: () => Promise<void>;
  /** Persist the current unsaved write-up (overwrite replaces an existing save) */
  save: (analysis: string, model: string, overwrite?: boolean) => Promise<void>;
  showAnalyse: boolean;
  showContextOptions: boolean;
  analysisText: string | null;
  modelLabel: string | null;
};

/**
 * Shared coach-analysis load/save/analyse state for desktop and mobile shells.
 * Handles 409 (existing save) and keeps unsaved text on save failure.
 */
export function useCoachAnalysis(activityId: number): UseCoachAnalysisResult {
  const [state, setState] = useState<CoachAnalyseState>({ status: "checking" });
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

  /** Request a write-up; `regenerate` bypasses the one-shot saved check */
  const runAnalysis = useCallback(
    async (regenerate: boolean, previous: CoachAnalyseState | null) => {
      setState({ status: "loading" });

      try {
        const response = await fetch(`/api/activities/${activityId}/analyse`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            includeHealth: contextOptions.includeHealth,
            includeWorkouts: contextOptions.includeWorkouts,
            includePlan: contextOptions.includePlan,
            ...(regenerate ? { regenerate: true } : {}),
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
          model: data.model ?? "llm",
          // A refreshed write-up replaces the saved file when the user saves it
          ...(regenerate ? { overwrite: true } : {}),
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to analyse workout";
        // A failed refresh falls back to the previous saved write-up
        if (previous?.status === "saved") {
          setState({ ...previous, refreshError: message });
          return;
        }
        setState({ status: "error", message, canAnalyse: true });
      }
    },
    [activityId, contextOptions],
  );

  const analyse = useCallback(() => runAnalysis(false, null), [runAnalysis]);

  const refresh = useCallback(
    () => runAnalysis(true, state),
    [runAnalysis, state],
  );

  const save = useCallback(
    async (analysis: string, model: string, overwrite = false) => {
      setState({ status: "saving", analysis, model });

      try {
        const response = await fetch(`/api/activities/${activityId}/analyse`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            analysis,
            model,
            ...(overwrite ? { overwrite: true } : {}),
          }),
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
          overwrite,
        });
      }
    },
    [activityId],
  );

  const showAnalyse =
    state.status === "idle" || (state.status === "error" && state.canAnalyse);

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

  return {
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
  };
}
