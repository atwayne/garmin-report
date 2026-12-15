"use client";

import { useEffect, useState } from "react";
import {
  FUELING_KINDS,
  formatActivityFuelingSummary,
  formatFuelGelNutrition,
  formatFuelingEntrySummary,
  isActivityFuelingInputReady,
  type ActivityFuelingEntry,
  type ActivityFuelingInput,
  type FuelGel,
  type FuelingKind,
} from "@/lib/fuelingTypes";

type WorkoutFuelingProps = {
  activityId: number;
  /** Desktop uses the report panel chrome; mobile uses card chrome */
  layout?: "desktop" | "mobile";
};

type FuelingDraft = {
  kind: FuelingKind;
  gelId: string;
  quantity: string;
  distanceKm: string;
};

const EMPTY_DRAFT: FuelingDraft = {
  kind: "gel",
  gelId: "",
  quantity: "1",
  distanceKm: "",
};

/** Shared 16×16 stroke icon props for fueling controls */
const ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  "aria-hidden": true as const,
};

/** Bottle / gel glyph used as the expand-collapse control */
function FuelingIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M9 3h6v3l2 2v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8l2-2V3Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M9 11h6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Pencil glyph for editing a logged entry */
function EditEntryIcon() {
  return (
    <svg {...ICON_PROPS}>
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
  );
}

/** Trash glyph for removing a logged entry */
function DeleteEntryIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M3 6h18M9 6V4h6v2M8 6l1 14h6l1-14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Convert draft form strings into an API payload */
function draftToInput(draft: FuelingDraft): ActivityFuelingInput {
  const quantity = Number(draft.quantity);
  const distanceRaw = draft.distanceKm.trim();
  const gelId = Number(draft.gelId);
  return {
    kind: draft.kind,
    gelId:
      draft.kind === "gel" && Number.isInteger(gelId) && gelId > 0
        ? gelId
        : null,
    quantity: Number.isFinite(quantity) ? quantity : Number.NaN,
    distanceKm:
      distanceRaw === ""
        ? null
        : Number.isFinite(Number(distanceRaw))
          ? Number(distanceRaw)
          : Number.NaN,
  };
}

/** Seed the editor from a saved entry */
function entryToDraft(entry: ActivityFuelingEntry): FuelingDraft {
  return {
    kind: entry.kind,
    gelId: entry.gelId != null ? String(entry.gelId) : "",
    quantity: String(entry.quantity),
    distanceKm: entry.distanceKm != null ? String(entry.distanceKm) : "",
  };
}

/**
 * Workout fueling log on the activity detail page.
 * Icon button toggles editable controls vs a compact recorded summary.
 */
export function WorkoutFueling({
  activityId,
  layout = "desktop",
}: WorkoutFuelingProps) {
  const [entries, setEntries] = useState<ActivityFuelingEntry[]>([]);
  const [gels, setGels] = useState<FuelGel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Starts collapsed so the detail page stays compact */
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState<FuelingDraft>({ ...EMPTY_DRAFT });
  /** null = adding; number = editing that entry */
  const [editingId, setEditingId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setExpanded(false);
      setEditingId(null);
      setDraft({ ...EMPTY_DRAFT });

      try {
        const response = await fetch(`/api/activities/${activityId}/fueling`);
        const data = (await response.json()) as {
          entries?: ActivityFuelingEntry[];
          gels?: FuelGel[];
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load workout fueling");
        }

        if (cancelled) return;
        const loadedGels = data.gels ?? [];
        setEntries(data.entries ?? []);
        setGels(loadedGels);
        // Preselect the first catalog gel so a serving can be logged quickly
        setDraft({
          ...EMPTY_DRAFT,
          gelId: loadedGels[0] ? String(loadedGels[0].id) : "",
        });
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Failed to load workout fueling";
        setError(message);
        setEntries([]);
        setGels([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [activityId]);

  /** Apply the list returned after create / update / delete */
  function applyPayload(data: {
    entries?: ActivityFuelingEntry[];
    gels?: FuelGel[];
  }) {
    setEntries(data.entries ?? []);
    if (data.gels) setGels(data.gels);
  }

  function resetEditor() {
    setEditingId(null);
    setDraft({
      ...EMPTY_DRAFT,
      gelId: gels[0] ? String(gels[0].id) : "",
    });
  }

  function startEdit(entry: ActivityFuelingEntry) {
    setEditingId(entry.id);
    setDraft(entryToDraft(entry));
    setError(null);
  }

  async function handleSave() {
    const payload = draftToInput(draft);
    if (!isActivityFuelingInputReady(payload)) return;

    setBusy(true);
    setError(null);
    try {
      const isEdit = editingId != null;
      const response = await fetch(
        isEdit
          ? `/api/activities/${activityId}/fueling/${editingId}`
          : `/api/activities/${activityId}/fueling`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await response.json()) as {
        entries?: ActivityFuelingEntry[];
        gels?: FuelGel[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save workout fueling");
      }
      applyPayload(data);
      resetEditor();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save workout fueling",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(entry: ActivityFuelingEntry) {
    const confirmed = window.confirm(
      `Remove ${formatFuelingEntrySummary(entry)}?`,
    );
    if (!confirmed) return;

    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/activities/${activityId}/fueling/${entry.id}`,
        { method: "DELETE" },
      );
      const data = (await response.json()) as {
        entries?: ActivityFuelingEntry[];
        gels?: FuelGel[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to delete workout fueling");
      }
      applyPayload(data);
      if (editingId === entry.id) resetEditor();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to delete workout fueling",
      );
    } finally {
      setBusy(false);
    }
  }

  const payload = draftToInput(draft);
  const draftReady = isActivityFuelingInputReady(payload);
  const selectedGel =
    draft.kind === "gel"
      ? gels.find((gel) => String(gel.id) === draft.gelId)
      : undefined;
  const sectionClass =
    layout === "mobile"
      ? "mobile-card workout-fueling"
      : "panel workout-fueling";
  const titleClass =
    layout === "mobile" ? "mobile-card__title" : "splits-title";

  return (
    <section className={sectionClass}>
      <div className="splits-header workout-fueling__header">
        {layout === "mobile" ? (
          <h2 className={titleClass}>Fueling</h2>
        ) : (
          <h3 className={titleClass}>Fueling</h3>
        )}
        <button
          type="button"
          className={
            expanded
              ? "workout-fueling__icon-btn workout-fueling__icon-btn--active"
              : "workout-fueling__icon-btn"
          }
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse fueling" : "Expand fueling"}
          title={expanded ? "Collapse fueling" : "Expand fueling"}
          onClick={() => setExpanded((prev) => !prev)}
        >
          <FuelingIcon />
        </button>
      </div>

      {loading ? <p className="muted">Loading fueling…</p> : null}

      {!loading && !expanded ? (
        <p className="workout-fueling__summary">
          {formatActivityFuelingSummary(entries)}
        </p>
      ) : null}

      {!loading && expanded ? (
        <div className="workout-fueling__editor">
          {error ? <p className="error">{error}</p> : null}

          {entries.length === 0 ? (
            <p className="muted">No fueling recorded for this workout yet.</p>
          ) : (
            <ul className="workout-fueling__list">
              {entries.map((entry) => (
                <li key={entry.id} className="workout-fueling__item">
                  <div className="workout-fueling__item-body">
                    <p className="workout-fueling__item-title">
                      {formatFuelingEntrySummary(entry)}
                    </p>
                    {entry.kind === "gel" &&
                    entry.carbsG != null &&
                    entry.caffeineMg != null ? (
                      <p className="workout-fueling__item-meta muted">
                        {formatFuelGelNutrition({
                          carbsG: entry.carbsG,
                          caffeineMg: entry.caffeineMg,
                        })}
                      </p>
                    ) : null}
                  </div>
                  <div className="workout-fueling__item-actions">
                    <button
                      type="button"
                      className="workout-fueling__icon-btn"
                      disabled={busy}
                      title="Edit fueling entry"
                      aria-label={`Edit ${formatFuelingEntrySummary(entry)}`}
                      onClick={() => startEdit(entry)}
                    >
                      <EditEntryIcon />
                    </button>
                    <button
                      type="button"
                      className="workout-fueling__icon-btn"
                      disabled={busy}
                      title="Remove fueling entry"
                      aria-label={`Remove ${formatFuelingEntrySummary(entry)}`}
                      onClick={() => void handleDelete(entry)}
                    >
                      <DeleteEntryIcon />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="workout-fueling__form">
            <p className="workout-fueling__form-title">
              {editingId != null ? "Edit entry" : "Add entry"}
            </p>

            <div
              className="workout-fueling__kinds"
              role="group"
              aria-label="Fueling type"
            >
              {(Object.values(FUELING_KINDS) as Array<{
                id: FuelingKind;
                label: string;
              }>).map((kind) => {
                const selected = draft.kind === kind.id;
                return (
                  <button
                    key={kind.id}
                    type="button"
                    className={selected ? "btn btn--active" : "btn"}
                    aria-pressed={selected}
                    disabled={busy}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        kind: kind.id,
                        quantity: kind.id === "water" ? "200" : "1",
                        gelId:
                          kind.id === "gel"
                            ? prev.gelId || (gels[0] ? String(gels[0].id) : "")
                            : "",
                      }))
                    }
                  >
                    {kind.label}
                  </button>
                );
              })}
            </div>

            {draft.kind === "gel" ? (
              <>
                {gels.length === 0 ? (
                  <p className="muted">
                    Add a gel in the Fueling module before logging servings.
                  </p>
                ) : (
                  <label className="workout-fueling__field">
                    <span className="workout-fueling__label">Gel</span>
                    <select
                      className="workout-fueling__input"
                      // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                      suppressHydrationWarning
                      value={draft.gelId}
                      disabled={busy}
                      onChange={(event) =>
                        setDraft((prev) => ({
                          ...prev,
                          gelId: event.target.value,
                        }))
                      }
                    >
                      <option value="">Select a gel</option>
                      {gels.map((gel) => (
                        <option key={gel.id} value={gel.id}>
                          {gel.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {selectedGel ? (
                  <p className="workout-fueling__hint muted">
                    {formatFuelGelNutrition(selectedGel)}
                  </p>
                ) : null}
                <label className="workout-fueling__field">
                  <span className="workout-fueling__label">
                    Amount consumed (servings)
                  </span>
                  <input
                    className="workout-fueling__input"
                    type="number"
                    // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                    suppressHydrationWarning
                    min={0.1}
                    step={0.1}
                    value={draft.quantity}
                    disabled={busy}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        quantity: event.target.value,
                      }))
                    }
                  />
                </label>
              </>
            ) : (
              <label className="workout-fueling__field">
                <span className="workout-fueling__label">
                  Amount consumed (ml)
                </span>
                <input
                  className="workout-fueling__input"
                  type="number"
                  // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                  suppressHydrationWarning
                  min={1}
                  step={1}
                  value={draft.quantity}
                  disabled={busy}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      quantity: event.target.value,
                    }))
                  }
                />
              </label>
            )}

            <label className="workout-fueling__field">
              <span className="workout-fueling__label">
                Distance (km, optional)
              </span>
              <input
                className="workout-fueling__input"
                type="number"
                // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                suppressHydrationWarning
                min={0}
                step={0.1}
                placeholder="e.g. 7"
                value={draft.distanceKm}
                disabled={busy}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    distanceKm: event.target.value,
                  }))
                }
              />
            </label>

            <div className="workout-fueling__actions">
              <button
                type="button"
                className="btn btn--active"
                disabled={busy || !draftReady}
                onClick={() => void handleSave()}
              >
                {busy
                  ? "Saving…"
                  : editingId != null
                    ? "Save changes"
                    : "Add fueling"}
              </button>
              {editingId != null ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={resetEditor}
                >
                  Cancel
                </button>
              ) : null}
            </div>
            <p className="workout-fueling__hint muted">
              Recorded fueling is included when you request coach analysis for
              this workout.
            </p>
          </div>
        </div>
      ) : null}

      {!loading && !expanded && error ? (
        <p className="error">{error}</p>
      ) : null}
    </section>
  );
}
