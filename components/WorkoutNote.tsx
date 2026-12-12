"use client";

import { useEffect, useState } from "react";

type WorkoutNoteProps = {
  activityId: number;
};

type NoteState =
  | { status: "loading" }
  | { status: "ready"; draft: string; saved: string }
  | { status: "saving"; draft: string; saved: string }
  | { status: "error"; message: string; draft: string; saved: string };

/**
 * Athlete note on the activity detail page.
 * Saved notes render read-only until the user chooses edit mode.
 * Persists to training_plan.db and feeds coach analysis prompts.
 */
export function WorkoutNote({ activityId }: WorkoutNoteProps) {
  const [state, setState] = useState<NoteState>({ status: "loading" });
  const [saveError, setSaveError] = useState<string | null>(null);
  /** False once a non-empty note is saved; empty notes stay in the editor */
  const [editing, setEditing] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setState({ status: "loading" });
      setSaveError(null);

      try {
        const response = await fetch(`/api/activities/${activityId}/note`);
        const data = (await response.json()) as {
          note?: string | null;
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load workout note");
        }

        if (cancelled) return;

        const note = data.note?.trim() ?? "";
        setState({ status: "ready", draft: note, saved: note });
        // Saved content starts read-only; blank notes open ready to type
        setEditing(!note);
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Failed to load workout note";
        setState({ status: "error", message, draft: "", saved: "" });
        setEditing(true);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [activityId]);

  async function handleSave() {
    if (state.status !== "ready" && state.status !== "error") return;

    const draft = state.draft;
    setSaveError(null);
    setState({ status: "saving", draft, saved: state.saved });

    try {
      const response = await fetch(`/api/activities/${activityId}/note`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: draft }),
      });
      const data = (await response.json()) as {
        note?: string | null;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save workout note");
      }

      const saved = data.note?.trim() ?? "";
      setState({ status: "ready", draft: saved, saved });
      // Return to read-only when there is content; keep editor for empty notes
      setEditing(!saved);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save workout note";
      setSaveError(message);
      setState({
        status: "ready",
        draft,
        saved: state.saved,
      });
    }
  }

  /** Leave edit mode and restore the last saved text */
  function handleCancelEdit() {
    if (state.status === "loading" || state.status === "saving") return;
    setSaveError(null);
    setState({
      status: "ready",
      draft: state.saved,
      saved: state.saved,
    });
    setEditing(false);
  }

  const draft = state.status === "loading" ? "" : state.draft;
  const saved = state.status === "loading" ? "" : state.saved;
  const dirty = draft !== saved;
  const busy = state.status === "loading" || state.status === "saving";
  const showEditor = editing || !saved;

  return (
    <section className="panel workout-note-panel">
      <div className="splits-header">
        <h3 className="splits-title">Workout note</h3>
        <div className="workout-note__actions">
          {showEditor ? (
            <>
              {dirty || state.status === "saving" ? (
                <button
                  type="button"
                  className="btn btn--active"
                  onClick={() => void handleSave()}
                  disabled={busy}
                >
                  {state.status === "saving" ? "Saving…" : "Save"}
                </button>
              ) : null}
              {/* Cancel only when leaving a previously saved read-only note */}
              {saved && state.status !== "saving" ? (
                <button
                  type="button"
                  className="btn"
                  onClick={handleCancelEdit}
                  disabled={busy}
                >
                  Cancel
                </button>
              ) : null}
            </>
          ) : (
            <button
              type="button"
              className="workout-note__icon-btn"
              aria-label="Edit workout note"
              title="Edit note"
              onClick={() => setEditing(true)}
            >
              {/* Inline pencil icon avoids an extra dependency */}
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 20h9"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <path
                  d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}
        </div>
      </div>

      {state.status === "loading" ? (
        <p className="muted">Loading note…</p>
      ) : null}

      {state.status === "error" && !draft ? (
        <p className="error">{state.message}</p>
      ) : null}

      {state.status !== "loading" && showEditor ? (
        <>
          <label className="workout-note__label" htmlFor="workout-note-input">
            How did this workout feel? Pain, fatigue, or other observations.
          </label>
          <textarea
            id="workout-note-input"
            // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
            suppressHydrationWarning
            className="workout-note__input"
            rows={4}
            placeholder="e.g. Legs heavy after yesterday's long run; mild tightness on the left calf…"
            value={draft}
            disabled={busy}
            onChange={(event) =>
              setState((prev) => {
                if (prev.status === "loading") return prev;
                return {
                  status: prev.status === "saving" ? "saving" : "ready",
                  draft: event.target.value,
                  saved: prev.saved,
                };
              })
            }
          />
          <p className="workout-note__hint muted">
            Saved notes are included when you request coach analysis for this
            workout or when recent workouts are attached as context.
          </p>
          {saveError ? <p className="error">{saveError}</p> : null}
        </>
      ) : null}

      {/* Read-only presentation of the last saved note */}
      {state.status !== "loading" && !showEditor ? (
        <div className="workout-note__view">
          <p className="workout-note__view-text">{saved}</p>
          <p className="workout-note__hint muted">
            Saved notes are included when you request coach analysis for this
            workout or when recent workouts are attached as context.
          </p>
        </div>
      ) : null}
    </section>
  );
}
