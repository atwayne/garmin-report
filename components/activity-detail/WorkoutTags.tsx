"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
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
 * One compact input: type to match builtins (popup), Tab to add a custom tag.
 */
export function WorkoutTags({ activityId }: WorkoutTagsProps) {
  const [state, setState] = useState<TagsState>({ status: "loading" });
  const [input, setInput] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  /** False once tags are loaded; empty sets stay editable */
  const [editing, setEditing] = useState(true);
  /** Highlighted suggestion index in the match popup */
  const [activeSuggestion, setActiveSuggestion] = useState(0);
  const [popupOpen, setPopupOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setState({ status: "loading" });
      setSaveError(null);
      setInput("");
      setPopupOpen(false);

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
      setInput("");
      setPopupOpen(false);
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
    setInput("");
    setPopupOpen(false);
    setState({
      status: "ready",
      draft: state.saved,
      saved: state.saved,
    });
    setEditing(false);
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

  /** Commit a tag name into the draft and clear the input */
  function commitTag(raw: string) {
    if (state.status === "loading" || state.status === "saving") return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const next = dedupeTagNames([...state.draft, trimmed]);
    setState({
      status: state.status === "error" ? "ready" : state.status,
      draft: next,
      saved: state.saved,
    });
    setInput("");
    setPopupOpen(false);
    setActiveSuggestion(0);
    // Keep focus in the input for rapid multi-tag entry
    inputRef.current?.focus();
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

  // Builtin suggestions that match the typed prefix and are not already assigned
  const suggestions = useMemo(() => {
    const query = normalizeTagName(input);
    if (!query) return [];
    const assigned = new Set(draft.map(normalizeTagName));
    return COMMON_WORKOUT_TAGS.filter((tag) => {
      const key = normalizeTagName(tag);
      if (assigned.has(key)) return false;
      return key.includes(query);
    });
  }, [input, draft]);

  // Keep the highlighted suggestion in range when the match list changes
  useEffect(() => {
    if (suggestions.length === 0) {
      setActiveSuggestion(0);
      return;
    }
    setActiveSuggestion((prev) =>
      Math.min(prev, suggestions.length - 1),
    );
  }, [suggestions]);

  function handleInputChange(value: string) {
    setInput(value);
    setPopupOpen(value.trim().length > 0);
    setActiveSuggestion(0);
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (busy) return;

    const trimmed = input.trim();
    const hasMatches = popupOpen && suggestions.length > 0;

    if (event.key === "ArrowDown" && hasMatches) {
      event.preventDefault();
      setActiveSuggestion((prev) => (prev + 1) % suggestions.length);
      return;
    }

    if (event.key === "ArrowUp" && hasMatches) {
      event.preventDefault();
      setActiveSuggestion(
        (prev) => (prev - 1 + suggestions.length) % suggestions.length,
      );
      return;
    }

    if (event.key === "Escape") {
      if (popupOpen) {
        event.preventDefault();
        setPopupOpen(false);
      }
      return;
    }

    // Tab / Enter: pick highlighted builtin when matches exist; otherwise finish custom text
    if (event.key === "Tab" || event.key === "Enter") {
      if (!trimmed) return;
      event.preventDefault();
      if (hasMatches) {
        commitTag(suggestions[activeSuggestion] ?? trimmed);
        return;
      }
      // No builtin match — finish as a custom tag
      commitTag(trimmed);
    }
  }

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
              <span
                key={normalizeTagName(tag)}
                className="detail-tags__chip"
                role="listitem"
              >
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
            <div className="detail-tags__editor">
              <div className="detail-tags__chips" role="list">
                {draft.map((tag) => (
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
                ))}
              </div>

              {/* Single input: popup for builtin matches, Tab for custom tags */}
              <div className="detail-tags__input-wrap">
                <input
                  ref={inputRef}
                  id="workout-tag-input"
                  // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                  suppressHydrationWarning
                  className="detail-tags__input"
                  type="text"
                  placeholder={draft.length === 0 ? "Add tag…" : "Add…"}
                  value={input}
                  disabled={busy}
                  autoComplete="off"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={popupOpen && suggestions.length > 0}
                  aria-controls={listboxId}
                  aria-activedescendant={
                    popupOpen && suggestions.length > 0
                      ? `${listboxId}-${activeSuggestion}`
                      : undefined
                  }
                  onChange={(event) => handleInputChange(event.target.value)}
                  onKeyDown={handleInputKeyDown}
                  onFocus={() => {
                    if (input.trim()) setPopupOpen(true);
                  }}
                  onBlur={() => {
                    // Delay so a popup click can commit before the list unmounts
                    window.setTimeout(() => setPopupOpen(false), 120);
                  }}
                />
                {popupOpen && suggestions.length > 0 ? (
                  <ul
                    id={listboxId}
                    className="detail-tags__popup"
                    role="listbox"
                    aria-label="Matching tags"
                  >
                    {suggestions.map((tag, index) => (
                      <li key={tag} role="presentation">
                        <button
                          type="button"
                          id={`${listboxId}-${index}`}
                          role="option"
                          aria-selected={index === activeSuggestion}
                          className={
                            index === activeSuggestion
                              ? "detail-tags__popup-item detail-tags__popup-item--active"
                              : "detail-tags__popup-item"
                          }
                          onMouseDown={(event) => {
                            // Prevent input blur from closing before click commits
                            event.preventDefault();
                            commitTag(tag);
                          }}
                          onMouseEnter={() => setActiveSuggestion(index)}
                        >
                          {tag}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>

            <div className="detail-tags__actions">
              {dirty || state.status === "saving" ? (
                <button
                  type="button"
                  className="detail-tags__action-btn detail-tags__action-btn--primary"
                  onClick={() => void handleSave()}
                  disabled={busy}
                >
                  {state.status === "saving" ? "Saving…" : "Save"}
                </button>
              ) : null}
              {saved.length > 0 && state.status !== "saving" ? (
                <button
                  type="button"
                  className="detail-tags__action-btn"
                  onClick={handleCancelEdit}
                  disabled={busy}
                >
                  Cancel
                </button>
              ) : null}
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
