"use client";

import {
  VIEW_MODE_OPTIONS,
  type ViewModeId,
} from "@/lib/viewMode";

type ViewModeToggleProps = {
  value: ViewModeId;
  onChange: (mode: ViewModeId) => void;
};

/** Segmented control to switch between list and chart views */
export function ViewModeToggle({ value, onChange }: ViewModeToggleProps) {
  return (
    <div className="view-mode" role="group" aria-label="Display mode">
      {VIEW_MODE_OPTIONS.map((option) => {
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            className={
              selected ? "view-mode__btn view-mode__btn--active" : "view-mode__btn"
            }
            aria-pressed={selected}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
