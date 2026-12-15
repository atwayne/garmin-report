"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  dedupeTagNames,
  normalizeTagName,
  type WorkoutTag,
} from "@/lib/tagTypes";

/** Advanced list filters controlled from the home toolbar drawer */
export type AdvancedFilters = {
  raceOnly: boolean;
  /** Empty string means no minimum bound */
  minDistanceKm: string;
  /** Empty string means no maximum bound */
  maxDistanceKm: string;
  /** Selected athlete tags (case-insensitive); empty means no tag filter */
  tags: string[];
};

export const DEFAULT_ADVANCED_FILTERS: AdvancedFilters = {
  raceOnly: false,
  minDistanceKm: "",
  maxDistanceKm: "",
  tags: [],
};

/** Preset distance bands (km) for common race distances */
const DISTANCE_PRESETS = [
  { id: "half", label: "Half marathon", minKm: "21", maxKm: "22" },
  { id: "full", label: "Marathon", minKm: "42", maxKm: "43" },
] as const;

type AdvancedFilterDrawerProps = {
  value: AdvancedFilters;
  onChange: (next: AdvancedFilters) => void;
};

/** True when any advanced filter differs from the defaults */
export function hasActiveAdvancedFilters(value: AdvancedFilters): boolean {
  return (
    value.raceOnly ||
    value.minDistanceKm.trim() !== "" ||
    value.maxDistanceKm.trim() !== "" ||
    value.tags.length > 0
  );
}

/** Toolbar trigger + slide-in drawer for race / distance / tag filters */
export function AdvancedFilterDrawer({
  value,
  onChange,
}: AdvancedFilterDrawerProps) {
  const [open, setOpen] = useState(false);
  const [availableTags, setAvailableTags] = useState<WorkoutTag[]>([]);
  const [tagsLoading, setTagsLoading] = useState(false);
  const [tagsError, setTagsError] = useState<string | null>(null);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const active = hasActiveAdvancedFilters(value);

  // Close on Escape and lock background scroll while the drawer is open
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Focus the close control when the drawer opens for keyboard users
  useEffect(() => {
    if (open) {
      closeRef.current?.focus();
    }
  }, [open]);

  // Refresh used tags whenever the drawer opens so new labels appear
  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function loadTags() {
      setTagsLoading(true);
      setTagsError(null);
      try {
        const response = await fetch("/api/tags");
        const data = (await response.json()) as {
          tags?: WorkoutTag[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load tags");
        }
        if (cancelled) return;
        setAvailableTags(data.tags ?? []);
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Failed to load tags";
        setTagsError(message);
        setAvailableTags([]);
      } finally {
        if (!cancelled) setTagsLoading(false);
      }
    }

    void loadTags();
    return () => {
      cancelled = true;
    };
  }, [open]);

  function toggleTag(tagName: string) {
    const key = normalizeTagName(tagName);
    const selected = value.tags.some(
      (name) => normalizeTagName(name) === key,
    );
    const nextTags = selected
      ? value.tags.filter((name) => normalizeTagName(name) !== key)
      : dedupeTagNames([...value.tags, tagName]);
    onChange({ ...value, tags: nextTags });
  }

  // Keep URL-selected tags visible even if they are no longer in use
  const tagOptions = (() => {
    const byKey = new Map<string, string>();
    for (const tag of availableTags) {
      byKey.set(normalizeTagName(tag.name), tag.name);
    }
    for (const name of value.tags) {
      const key = normalizeTagName(name);
      if (!byKey.has(key)) byKey.set(key, name);
    }
    return Array.from(byKey.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, name]) => ({ key, name }));
  })();

  return (
    <>
      <button
        type="button"
        className={
          active
            ? "filter-trigger filter-trigger--active"
            : "filter-trigger"
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Advanced filters"
        title="Advanced filters"
        onClick={() => setOpen(true)}
      >
        <FilterIcon />
        {active ? <span className="filter-trigger__dot" aria-hidden="true" /> : null}
      </button>

      {open ? (
        <div
          className="filter-overlay"
          role="presentation"
          onClick={(event) => {
            // Only dismiss when clicking the dimmed backdrop
            if (event.target === event.currentTarget) {
              setOpen(false);
            }
          }}
        >
          <aside
            className="filter-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <header className="filter-drawer__header">
              <h2 id={titleId} className="filter-drawer__title">
                Advanced filters
              </h2>
              <button
                ref={closeRef}
                type="button"
                className="filter-drawer__close"
                aria-label="Close advanced filters"
                onClick={() => setOpen(false)}
              >
                Close
              </button>
            </header>

            <div className="filter-drawer__body">
              <label className="filter-check">
                <input
                  type="checkbox"
                  // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                  suppressHydrationWarning
                  checked={value.raceOnly}
                  onChange={(event) =>
                    onChange({ ...value, raceOnly: event.target.checked })
                  }
                />
                <span>Race only</span>
              </label>
              <p className="filter-drawer__hint">
                Show activities marked as a race in Garmin.
              </p>

              <fieldset className="filter-distance">
                <legend className="filter-distance__legend">
                  Distance range (km)
                </legend>
                <div className="filter-distance__fields">
                  <label className="filter-distance__field">
                    <span>Min</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.1"
                      placeholder="Any"
                      // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                      suppressHydrationWarning
                      value={value.minDistanceKm}
                      onChange={(event) =>
                        onChange({
                          ...value,
                          minDistanceKm: event.target.value,
                        })
                      }
                    />
                  </label>
                  <span className="filter-distance__sep" aria-hidden="true">
                    –
                  </span>
                  <label className="filter-distance__field">
                    <span>Max</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.1"
                      placeholder="Any"
                      // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                      suppressHydrationWarning
                      value={value.maxDistanceKm}
                      onChange={(event) =>
                        onChange({
                          ...value,
                          maxDistanceKm: event.target.value,
                        })
                      }
                    />
                  </label>
                </div>

                <div
                  className="filter-distance__presets"
                  role="group"
                  aria-label="Distance presets"
                >
                  {DISTANCE_PRESETS.map((preset) => {
                    const selected =
                      value.minDistanceKm === preset.minKm &&
                      value.maxDistanceKm === preset.maxKm;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={
                          selected ? "btn btn--active" : "btn"
                        }
                        aria-pressed={selected}
                        onClick={() =>
                          onChange({
                            ...value,
                            minDistanceKm: preset.minKm,
                            maxDistanceKm: preset.maxKm,
                          })
                        }
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Athlete tags from training_plan.db (issue #15) */}
              <fieldset className="filter-tags">
                <legend className="filter-tags__legend">Tags</legend>
                <p className="filter-drawer__hint">
                  Show workouts that have any of the selected tags.
                </p>
                {tagsLoading ? (
                  <p className="filter-tags__empty muted">Loading tags…</p>
                ) : null}
                {tagsError ? <p className="error">{tagsError}</p> : null}
                {!tagsLoading && !tagsError && tagOptions.length === 0 ? (
                  <p className="filter-tags__empty muted">
                    No tags yet. Add tags on a workout detail page.
                  </p>
                ) : null}
                {!tagsLoading && tagOptions.length > 0 ? (
                  <div
                    className="filter-tags__presets"
                    role="group"
                    aria-label="Workout tags"
                  >
                    {tagOptions.map((tag) => {
                      const selected = value.tags.some(
                        (name) => normalizeTagName(name) === tag.key,
                      );
                      return (
                        <button
                          key={tag.key}
                          type="button"
                          className={selected ? "btn btn--active" : "btn"}
                          aria-pressed={selected}
                          onClick={() => toggleTag(tag.name)}
                        >
                          {tag.name}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </fieldset>
            </div>

            <footer className="filter-drawer__footer">
              <button
                type="button"
                className="btn"
                disabled={!active}
                onClick={() => onChange(DEFAULT_ADVANCED_FILTERS)}
              >
                Clear filters
              </button>
              <button
                type="button"
                className="filter-drawer__done"
                onClick={() => setOpen(false)}
              >
                Done
              </button>
            </footer>
          </aside>
        </div>
      ) : null}
    </>
  );
}

/** Simple funnel icon for the toolbar trigger */
function FilterIcon() {
  return (
    <svg
      className="filter-trigger__icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4 6h16M7 12h10M10 18h4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
