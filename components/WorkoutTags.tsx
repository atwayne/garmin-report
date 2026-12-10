"use client";

import { useEffect, useState } from "react";
import {
  COMMON_WORKOUT_TAGS,
  dedupeTagNames,
  normalizeTagName,
  type WorkoutTag,
} from "@/lib/tagTypes";

type WorkoutTagsProps = {
  activityId: number;
};

type TagsState =
  | { status: "loading" }
  | { status: "ready"; draft: string[]; saved: string[] }
  | { status: "saving"; draft: string[]; saved: string[] }
  | { status: "error"; message: string; draft: string[]; saved: string[] };

/**
 * Inline workout tags under the detail wellness chips.
 * Common presets + custom input; saves the full set via PUT.
 */
export function WorkoutTags({ activityId }: WorkoutTagsProps) {
  const [state, setState] = useState<TagsState>({ status: "loading" });
  const [customInput, setCustomInput] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  /** False once tags are loaded; empty sets stay editable */
  const [editing, setEditing] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setState({ status: "loading" });
      setSaveError(null);
      setCustomInput("");

      try {
        const response = await fetch(`/api/activities/${activityId}/tags`);
        const data = (await response.json()) as {
          tags?: WorkoutTag[];
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load workout tags");
        }

        if (cancelled) return;

        const names = (data.tags ?? []).map((tag) => tag.name);
        setState({ status: "ready", draft: names, saved: names });
        // Saved tags start read-only; blank sets open ready to edit
        setEditing(names.length === 0);
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Failed to load workout tags";
        setState({ status: "error", message, draft: [], saved: [] });
        setEditing(true);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [activityId]);

  async function handleSave(nextDraft?: string[]) {
    if (state.status !== "ready" && state.status !== "error") return;

    const draft = dedupeTagNames(nextDraft ?? state.draft);
    setSaveError(null);
    setState({ status: "saving", draft, saved: state.saved });

    try {
      const response = await fetch(`/api/activities/${activityId}/tags`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags: draft }),
      });
      const data = (await response.json()) as {
        tags?: WorkoutTag[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save workout tags");
      }

      const saved = (data.tags ?? []).map((tag) => tag.name);
      setState({ status: "ready", draft: saved, saved });
      setCustomInput("");
      // Return to read-only when there is content; keep editor for empty sets
      setEditing(saved.length === 0);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save workout tags";
      setSaveError(message);
      setState({
        status: "ready",
        draft,
        saved: state.saved,
      });
    }
  }

  /** Leave edit mode and restore the last saved tag list */
  function handleCancelEdit() {
    if (state.status === "loading" || state.status === "saving") return;
    setSaveError(null);
    setCustomInput("");
    setState({
      status: "ready",
      draft: state.saved,
      saved: state.saved,
    });
    setEditing(false);
  }

  function toggleCommonTag(tag: string) {
    if (state.status === "loading" || state.status === "saving") return;
    const key = normalizeTagName(tag);
    const hasTag = state.draft.some((name) => normalizeTagName(name) === key);
    const next = hasTag
      ? state.draft.filter((name) => normalizeTagName(name) !== key)
      : dedupeTagNames([...state.draft, tag]);
    setState({
      status: state.status === "error" ? "ready" : state.status,
      draft: next,
      saved: state.saved,
    });
  }

  function removeTag(tag: string) {
    if (state.status === "loading" || state.status === "saving") return;
    const key = normalizeTagName(tag);
    setState({
      status: state.status === "error" ? "ready" : state.status,
      draft: state.draft.filter((name) => normalizeTagName(name) !== key),
      saved: state.saved,
    });
  }

  function addCustomTag() {
    if (state.status === "loading" || state.status === "saving") return;
    const trimmed = customInput.trim();
    if (!trimmed) return;
    const next = dedupeTagNames([...state.draft, trimmed]);
    setState({
      status: state.status === "error" ? "ready" : state.status,
      draft: next,
      saved: state.saved,
    });
    setCustomInput("");
  }

  const draft = state.status === "loading" ? [] : state.draft;
  const saved = state.status === "loading" ? [] : state.saved;
  // Compare normalized sets so reordering alone does not look dirty
  const dirty = (() => {
    if (draft.length !== saved.length) return true;
    const savedKeys = new Set(saved.map(normalizeTagName));
    return draft.some((name) => !savedKeys.has(normalizeTagName(name)));
  })();
  const busy = state.status === "loading" || state.status === "saving";
  const showEditor = editing || saved.length === 0;

  return (
    <div className="detail-tags" aria-label="Workout tags">
      {state.status === "loading" ? (
        <p className="detail-tags__hint muted">Loading tags…</p>
      ) : null}

      {state.status === "error" && draft.length === 0 && !showEditor ? (
        <p className="error">{state.message}</p>
      ) : null}

      {/* Read-only chips when tags are saved and the editor is closed */}
      {state.status !== "loading" && !showEditor ? (
        <div className="detail-tags__row">
          <div className="detail-tags__chips" role="list">
            {saved.map((tag) => (
              <span key={normalizeTagName(tag)} className="detail-tags__chip" role="listitem">
                {tag}
              </span>
            ))}
          </div>
          <button
            type="button"
            className="detail-tags__edit-btn"
            aria-label="Edit workout tags"
            title="Edit tags"
            onClick={() => setEditing(true)}
            disabled={busy}
          >
            Edit
          </button>
        </div>
      ) : null}

      {state.status !== "loading" && showEditor ? (
        <>
          <div className="detail-tags__row">
            <div className="detail-tags__chips" role="list">
              {draft.length === 0 ? (
                <span className="detail-tags__hint muted">No tags yet</span>
              ) : (
                draft.map((tag) => (
                  <span
                    key={normalizeTagName(tag)}
                    className="detail-tags__chip detail-tags__chip--editable"
                    role="listitem"
                  >
                    {tag}
                    <button
                      type="button"
                      className="detail-tags__remove"
                      aria-label={`Remove tag ${tag}`}
                      onClick={() => removeTag(tag)}
                      disabled={busy}
                    >
                      ×
                    </button>
                  </span>
                ))
              )}
            </div>
            <div className="detail-tags__actions">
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
              {saved.length > 0 && state.status !== "saving" ? (
                <button
                  type="button"
                  className="btn"
                  onClick={handleCancelEdit}
                  disabled={busy}
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </div>

          <div
            className="detail-tags__presets"
            role="group"
            aria-label="Common tags"
          >
            {COMMON_WORKOUT_TAGS.map((tag) => {
              const selected = draft.some(
                (name) => normalizeTagName(name) === normalizeTagName(tag),
              );
              return (
                <button
                  key={tag}
                  type="button"
                  className={selected ? "btn btn--active" : "btn"}
                  aria-pressed={selected}
                  onClick={() => toggleCommonTag(tag)}
                  disabled={busy}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          <div className="detail-tags__custom">
            <label className="detail-tags__custom-label" htmlFor="workout-tag-input">
              Custom tag
            </label>
            <div className="detail-tags__custom-row">
              <input
                id="workout-tag-input"
                className="detail-tags__input"
                type="text"
                placeholder="e.g. Tempo feel"
                value={customInput}
                disabled={busy}
                onChange={(event) => setCustomInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addCustomTag();
                  }
                }}
              />
              <button
                type="button"
                className="btn"
                onClick={addCustomTag}
                disabled={busy || customInput.trim() === ""}
              >
                Add
              </button>
            </div>
          </div>

          {saveError ? <p className="error">{saveError}</p> : null}
          {state.status === "error" && draft.length === 0 ? (
            <p className="error">{state.message}</p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
