import {
  getQuickRange,
  shiftQuickRange,
  toLocalDateString,
} from "@/lib/format";
import type { DistanceGoalKind } from "@/lib/distanceGoalTypes";

/** Parse YYYY-MM-DD into local calendar parts */
function parseIsoDate(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * True when value is a real local calendar date (rejects 2026-02-31).
 * Reconstructs the date and checks it round-trips to the same string.
 */
export function isRealIsoDate(value: string): boolean {
  const parts = parseIsoDate(value);
  if (!parts) return false;
  const rebuilt = new Date(parts.year, parts.month - 1, parts.day);
  return toLocalDateString(rebuilt) === value.trim();
}

/** Resolved inclusive bounds for a weekly or monthly goal period */
export type DistanceGoalPeriodBounds = {
  kind: DistanceGoalKind;
  start: string;
  end: string;
};

/**
 * Resolve the canonical period containing `anchor` (or today when omitted).
 * For writes, callers should require start === the canonical Monday / 1st.
 */
export function resolveDistanceGoalPeriod(
  kind: DistanceGoalKind,
  anchor: string | null,
  now: Date = new Date(),
): DistanceGoalPeriodBounds | null {
  if (anchor == null || anchor.trim() === "") {
    const range = getQuickRange(kind, now);
    return { kind, start: range.from, end: range.to };
  }

  if (!isRealIsoDate(anchor)) return null;
  const parts = parseIsoDate(anchor)!;
  const date = new Date(parts.year, parts.month - 1, parts.day);
  const range = getQuickRange(kind, date);
  return { kind, start: range.from, end: range.to };
}

/** True when the period has ended relative to local today (read-only) */
export function isDistanceGoalPeriodEditable(
  end: string,
  today: string = toLocalDateString(new Date()),
): boolean {
  return end >= today;
}

/**
 * Shift a goal period by one week/month.
 * Unlike report date controls, future periods are allowed.
 */
export function shiftDistanceGoalPeriod(
  kind: DistanceGoalKind,
  start: string,
  direction: -1 | 1,
  now: Date = new Date(),
): DistanceGoalPeriodBounds {
  const shifted = shiftQuickRange(kind, start, direction, now);
  return { kind, start: shifted.from, end: shifted.to };
}
