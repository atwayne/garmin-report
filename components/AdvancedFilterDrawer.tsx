"use client";

import { useEffect, useId, useRef, useState } from "react";

/** Advanced list filters controlled from the home toolbar drawer */
export type AdvancedFilters = {
  raceOnly: boolean;
  /** Empty string means no minimum bound */
  minDistanceKm: string;
  /** Empty string means no maximum bound */
  maxDistanceKm: string;
};

export const DEFAULT_ADVANCED_FILTERS: AdvancedFilters = {
  raceOnly: false,
  minDistanceKm: "",
  maxDistanceKm: "",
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
    value.maxDistanceKm.trim() !== ""
  );
}

/** Toolbar trigger + slide-in drawer for race / distance filters */
export function AdvancedFilterDrawer({
  value,
  onChange,
}: AdvancedFilterDrawerProps) {
  const [open, setOpen] = useState(false);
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
        <span className="filter-trigger__label">Filters</span>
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
