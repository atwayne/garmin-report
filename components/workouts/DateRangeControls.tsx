"use client";

import { useMemo } from "react";
import {
  canShiftQuickRange,
  detectQuickRangeKind,
  getQuickRange,
  shiftQuickRange,
  type QuickRangeKind,
} from "@/lib/format";

type DateRangeControlsProps = {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
};

const PRESETS: { kind: QuickRangeKind; label: string }[] = [
  { kind: "today", label: "Today" },
  { kind: "week", label: "This week" },
  { kind: "month", label: "This month" },
  { kind: "year", label: "This year" },
];

/** Date inputs plus Today / This week / This month / This year with previous/next stepping */
export function DateRangeControls({
  from,
  to,
  onChange,
}: DateRangeControlsProps) {
  // Infer the active unit from the current range so prev/next survive reloads
  const activeKind = useMemo(
    () => detectQuickRangeKind(from, to),
    [from, to],
  );

  const canGoPrevious =
    activeKind != null && canShiftQuickRange(activeKind, from, -1);
  const canGoNext =
    activeKind != null && canShiftQuickRange(activeKind, from, 1);

  return (
    <div className="date-range">
      <div className="date-range__fields">
        <label className="date-range__field">
          <span>From</span>
          <input
            type="date"
            value={from}
            onChange={(event) => onChange({ from: event.target.value, to })}
            // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
            suppressHydrationWarning
          />
        </label>
        <label className="date-range__field">
          <span>To</span>
          <input
            type="date"
            value={to}
            onChange={(event) => onChange({ from, to: event.target.value })}
            // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
            suppressHydrationWarning
          />
        </label>
      </div>

      <div className="date-range__quick" role="group" aria-label="Quick ranges">
        <button
          type="button"
          className="btn date-range__step"
          aria-label="Previous range"
          disabled={!canGoPrevious}
          onClick={() => {
            if (!activeKind) return;
            onChange(shiftQuickRange(activeKind, from, -1));
          }}
        >
          ‹
        </button>

        {PRESETS.map((preset) => (
          <button
            key={preset.kind}
            type="button"
            className={
              activeKind === preset.kind ? "btn btn--active" : "btn"
            }
            aria-pressed={activeKind === preset.kind}
            onClick={() => onChange(getQuickRange(preset.kind))}
          >
            {preset.label}
          </button>
        ))}

        <button
          type="button"
          className="btn date-range__step"
          aria-label="Next range"
          disabled={!canGoNext}
          onClick={() => {
            if (!activeKind) return;
            onChange(shiftQuickRange(activeKind, from, 1));
          }}
        >
          ›
        </button>
      </div>
    </div>
  );
}
