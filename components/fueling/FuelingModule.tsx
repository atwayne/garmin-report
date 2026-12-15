"use client";

import { useEffect, useId, useState } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { AddIcon, DeleteIcon, EditIcon } from "@/components/ui/icons";
import {
  EMPTY_FUEL_GEL_INPUT,
  formatFuelGelNutrition,
  isFuelGelInputReady,
  type FuelGel,
  type FuelGelInput,
} from "@/lib/fuelingTypes";

type FuelingModuleProps = {
  /** Whether Fueling is the selected home tab (gates gel catalog loads) */
  active: boolean;
};

/** GET /api/fueling/gels payload */
type GelsApiResponse = {
  gels?: FuelGel[];
  error?: string;
};

/** Parse a numeric form field; blank stays NaN so save stays disabled */
function parseNumberField(value: string): number {
  if (value.trim() === "") return Number.NaN;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/** Build a ready-to-save payload from draft form state */
function toSavePayload(draft: FuelGelInput): FuelGelInput {
  return {
    name: draft.name.trim(),
    carbsG: draft.carbsG,
    caffeineMg: draft.caffeineMg,
  };
}

/**
 * Fueling module: create and manage gel definitions used on workout logs.
 * Carb and caffeine values are stored per serving.
 */
export function FuelingModule({ active }: FuelingModuleProps) {
  // Page owns `module` in the URL; Fueling has no private query keys
  const formTitleId = useId();

  const [gels, setGels] = useState<FuelGel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"idle" | "saving" | "deleting">("idle");

  /** null = creating; number = editing that gel id */
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<FuelGelInput>({
    ...EMPTY_FUEL_GEL_INPUT,
  });
  const [carbsText, setCarbsText] = useState("");
  const [caffeineText, setCaffeineText] = useState("0");

  /** Fetch the gel catalog from SQLite (used after saves while visible) */
  async function refreshGels() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/fueling/gels");
      const data = (await response.json()) as GelsApiResponse;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load gels");
      }
      setGels(data.gels ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load gels");
      setGels([]);
    } finally {
      setLoading(false);
    }
  }

  // Load gels when the tab is visible (and again when returning to it)
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function loadGels() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/fueling/gels");
        const data = (await response.json()) as GelsApiResponse;
        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load gels");
        }
        if (cancelled) return;
        setGels(data.gels ?? []);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load gels");
        setGels([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadGels();
    return () => {
      cancelled = true;
    };
  }, [active]);

  /** Open the form for a new gel */
  function startCreate() {
    setEditingId(null);
    setDraft({ ...EMPTY_FUEL_GEL_INPUT });
    setCarbsText("");
    setCaffeineText("0");
    setFormOpen(true);
    setError(null);
  }

  /** Open the form populated from an existing gel */
  function startEdit(gel: FuelGel) {
    setEditingId(gel.id);
    setDraft({
      name: gel.name,
      carbsG: gel.carbsG,
      caffeineMg: gel.caffeineMg,
    });
    setCarbsText(String(gel.carbsG));
    setCaffeineText(String(gel.caffeineMg));
    setFormOpen(true);
    setError(null);
  }

  function cancelForm() {
    setFormOpen(false);
    setEditingId(null);
    setDraft({ ...EMPTY_FUEL_GEL_INPUT });
    setCarbsText("");
    setCaffeineText("0");
  }

  async function handleSave() {
    const payload = toSavePayload(draft);
    if (!isFuelGelInputReady(payload)) return;

    setBusy("saving");
    setError(null);
    try {
      const isEdit = editingId != null;
      const response = await fetch(
        isEdit ? `/api/fueling/gels/${editingId}` : "/api/fueling/gels",
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await response.json()) as {
        gel?: FuelGel;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save gel");
      }
      cancelForm();
      await refreshGels();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save gel");
    } finally {
      setBusy("idle");
    }
  }

  async function handleDelete(gel: FuelGel) {
    const confirmed = window.confirm(
      `Delete “${gel.name}”? This cannot be undone.`,
    );
    if (!confirmed) return;

    setBusy("deleting");
    setError(null);
    try {
      const response = await fetch(`/api/fueling/gels/${gel.id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to delete gel");
      }
      if (editingId === gel.id) cancelForm();
      await refreshGels();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete gel");
    } finally {
      setBusy("idle");
    }
  }

  const savePayload = toSavePayload(draft);
  const draftReady = isFuelGelInputReady(savePayload);

  if (loading) {
    return (
      <section
        className="panel events-module"
        aria-labelledby="home-module-tab-fueling"
      >
        <AsyncStatus loading loadingText="Loading fueling products…" />
      </section>
    );
  }

  return (
    <section
      className="panel events-module"
      aria-labelledby="home-module-tab-fueling"
    >
      <div className="events-module__header">
        <div>
          <h2 className="events-module__title">Fueling</h2>
          <p className="events-module__copy muted">
            Save gels with carbohydrate and caffeine per serving, then log them
            on workout detail pages.
          </p>
        </div>
        <div className="events-module__header-actions">
          {!formOpen ? (
            <button
              type="button"
              className="events-module__icon-btn events-module__icon-btn--primary"
              onClick={startCreate}
              disabled={busy !== "idle"}
              title="Add gel"
              aria-label="Add gel"
            >
              <AddIcon />
            </button>
          ) : null}
        </div>
      </div>

      <AsyncStatus error={error} errorClassName="events-module__error" />

      {formOpen ? (
        <div className="events-form" role="form" aria-labelledby={formTitleId}>
          <h3 id={formTitleId} className="events-form__title">
            {editingId != null ? "Edit gel" : "New gel"}
          </h3>

          <label className="events-form__field">
            <span className="events-form__label">Name</span>
            <input
              className="events-form__input"
              type="text"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              placeholder="迈胜红胶"
              value={draft.name}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, name: event.target.value }))
              }
            />
          </label>

          <label className="events-form__field">
            <span className="events-form__label">
              Carbohydrate per serving (g)
            </span>
            <input
              className="events-form__input events-form__input--distance"
              type="number"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              min={0}
              step={0.1}
              placeholder="g"
              value={carbsText}
              onChange={(event) => {
                const value = event.target.value;
                setCarbsText(value);
                setDraft((prev) => ({
                  ...prev,
                  carbsG: parseNumberField(value),
                }));
              }}
            />
          </label>

          <label className="events-form__field">
            <span className="events-form__label">Caffeine per serving (mg)</span>
            <input
              className="events-form__input events-form__input--distance"
              type="number"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              min={0}
              step={0.1}
              placeholder="mg"
              value={caffeineText}
              onChange={(event) => {
                const value = event.target.value;
                setCaffeineText(value);
                setDraft((prev) => ({
                  ...prev,
                  caffeineMg: parseNumberField(value),
                }));
              }}
            />
          </label>

          <div className="events-form__actions">
            <button
              type="button"
              className="btn btn--active"
              disabled={busy !== "idle" || !draftReady}
              onClick={() => void handleSave()}
            >
              {busy === "saving" ? "Saving…" : "Save gel"}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy !== "idle"}
              onClick={cancelForm}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {gels.length === 0 && !formOpen ? (
        <AsyncStatus
          empty
          emptyText="No gels yet. Add products such as 迈胜红胶, SIS黑椒, or 迈胜咖啡因胶."
          className="events-module__empty"
        />
      ) : (
        <ul className="events-list">
          {gels.map((gel) => (
            <li key={gel.id} className="events-list__item">
              <div className="events-list__body">
                <div className="events-list__title-row">
                  <h3 className="events-list__name">{gel.name}</h3>
                </div>
                <p className="events-list__meta muted">
                  {formatFuelGelNutrition(gel)}
                </p>
              </div>
              <div className="events-list__actions">
                <button
                  type="button"
                  className="events-module__icon-btn"
                  disabled={busy !== "idle"}
                  title="Edit gel"
                  aria-label={`Edit ${gel.name}`}
                  onClick={() => startEdit(gel)}
                >
                  <EditIcon />
                </button>
                <button
                  type="button"
                  className="events-module__icon-btn"
                  disabled={busy !== "idle"}
                  title="Delete gel"
                  aria-label={`Delete ${gel.name}`}
                  onClick={() => void handleDelete(gel)}
                >
                  <DeleteIcon />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
