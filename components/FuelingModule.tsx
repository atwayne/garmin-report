"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import {
  EMPTY_FUEL_GEL_INPUT,
  formatFuelGelNutrition,
  isFuelGelInputReady,
  type FuelGel,
  type FuelGelInput,
} from "@/lib/fuelingTypes";
import type { HomeModuleId } from "@/lib/homeModule";

/** Shared 16×16 stroke icon props for fueling action buttons */
const ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  "aria-hidden": true as const,
};

/** Plus glyph for creating a gel definition */
function AddGelIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Pencil glyph for editing a gel definition */
function EditGelIcon() {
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

/** Trash glyph for deleting a gel definition */
function DeleteGelIcon() {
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

type FuelingModuleProps = {
  /** Active home module — used to gate URL sync */
  homeModule: HomeModuleId;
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
export function FuelingModule({ homeModule }: FuelingModuleProps) {
  const router = useRouter();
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

  // Keep module=fueling in the address bar while Fueling is the active tab
  useEffect(() => {
    if (homeModule !== "fueling") return;
    router.replace("/?module=fueling", { scroll: false });
  }, [homeModule, router]);

  /** Fetch the gel catalog from SQLite (used after saves) */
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

  // Load gels once on mount
  useEffect(() => {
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
  }, []);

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
        <p className="muted">Loading fueling products…</p>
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
              <AddGelIcon />
            </button>
          ) : null}
        </div>
      </div>

      {error ? <p className="error events-module__error">{error}</p> : null}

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
        <p className="events-module__empty muted">
          No gels yet. Add products such as 迈胜红胶, SIS黑椒, or 迈胜咖啡因胶.
        </p>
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
                  <EditGelIcon />
                </button>
                <button
                  type="button"
                  className="events-module__icon-btn"
                  disabled={busy !== "idle"}
                  title="Delete gel"
                  aria-label={`Delete ${gel.name}`}
                  onClick={() => void handleDelete(gel)}
                >
                  <DeleteGelIcon />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
