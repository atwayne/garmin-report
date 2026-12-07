"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";

type CoachAnalyseProps = {
  activityId: number;
};

type AnalyseState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; analysis: string; model: string };

/**
 * Analyse button + coach write-up panel for the activity detail page.
 * Calls the server route so DEEPSEEK_API_KEY never reaches the browser.
 */
export function CoachAnalyse({ activityId }: CoachAnalyseProps) {
  const [state, setState] = useState<AnalyseState>({ status: "idle" });

  async function handleAnalyse() {
    setState({ status: "loading" });

    try {
      const response = await fetch(`/api/activities/${activityId}/analyse`, {
        method: "POST",
      });
      const data = (await response.json()) as {
        analysis?: string;
        model?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to analyse workout");
      }

      if (!data.analysis?.trim()) {
        throw new Error("Coach response was empty");
      }

      setState({
        status: "ready",
        analysis: data.analysis.trim(),
        model: data.model ?? "deepseek",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to analyse workout";
      setState({ status: "error", message });
    }
  }

  return (
    <section className="panel coach-panel">
      <div className="splits-header">
        <h3 className="splits-title">Coach analysis</h3>
        <button
          type="button"
          className="btn btn--active"
          onClick={() => void handleAnalyse()}
          disabled={state.status === "loading"}
        >
          {state.status === "loading" ? "Analysing…" : "Analyse"}
        </button>
      </div>

      {state.status === "idle" ? (
        <p className="muted">
          Send this workout&apos;s metrics to DeepSeek for coach feedback on
          pacing, effort, and next steps.
        </p>
      ) : null}

      {state.status === "loading" ? (
        <p className="muted">Asking the coach…</p>
      ) : null}

      {state.status === "error" ? (
        <p className="error">{state.message}</p>
      ) : null}

      {state.status === "ready" ? (
        <div className="coach-response">
          <p className="coach-response__meta muted">via {state.model}</p>
          {/* DeepSeek returns Markdown; render headings/lists/emphasis properly */}
          <div className="coach-response__body">
            <ReactMarkdown>{state.analysis}</ReactMarkdown>
          </div>
        </div>
      ) : null}
    </section>
  );
}
