"use client";

import { getQuickRange } from "@/lib/format";

type DateRangeControlsProps = {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
};

/** Date inputs plus Today / This month / This year quick actions */
export function DateRangeControls({
  from,
  to,
  onChange,
}: DateRangeControlsProps) {
  return (
    <div className="date-range">
      <div className="date-range__fields">
        <label className="date-range__field">
          <span>From</span>
          <input
            type="date"
            value={from}
            onChange={(event) => onChange({ from: event.target.value, to })}
          />
        </label>
        <label className="date-range__field">
          <span>To</span>
          <input
            type="date"
            value={to}
            onChange={(event) => onChange({ from, to: event.target.value })}
          />
        </label>
      </div>

      <div className="date-range__quick" role="group" aria-label="Quick ranges">
        <button
          type="button"
          className="btn"
          onClick={() => onChange(getQuickRange("today"))}
        >
          Today
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => onChange(getQuickRange("month"))}
        >
          This month
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => onChange(getQuickRange("year"))}
        >
          This year
        </button>
      </div>
    </div>
  );
}
