import { detectQuickRangeKind } from "@/lib/format";
import {
  SHARE_CARD_MIN_HEIGHT_PX,
  SHARE_CARD_WIDTH_PX,
} from "@/lib/shareThumbnails";

/** Horizontal padding inside the yearly poster, in CSS pixels */
export const YEARLY_REPORT_PAD_X_PX = 16;

/** Approximate mosaic viewport under the title/stats header on the iPhone canvas */
export const YEARLY_REPORT_MOSAIC_HEIGHT_PX = 740;

/** True when Workouts is showing a calendar year (this year or a past year) */
export function isYearlyReportRange(
  from: string,
  to: string,
  now: Date = new Date(),
): boolean {
  return detectQuickRangeKind(from, to, now) === "year";
}

/** Four-digit year for the poster title, falling back to the from-date prefix */
export function yearlyReportYear(from: string): string {
  return from.slice(0, 4);
}

/** Inclusive day count between two YYYY-MM-DD dates */
function inclusiveDayCount(from: string, to: string): number {
  const start = parseLocalDate(from);
  const end = parseLocalDate(to);
  if (!start || !end) return 1;
  const ms = end.getTime() - start.getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

/** Parse YYYY-MM-DD as a local Date, or null when the string is incomplete */
function parseLocalDate(value: string): Date | null {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

/**
 * Average weekly distance in meters across the selected year.
 * Uses the inclusive day span so a partial "this year" still averages fairly.
 */
export function yearlyWeeklyDistanceM(
  totalDistanceM: number,
  from: string,
  to: string,
): number {
  const weeks = inclusiveDayCount(from, to) / 7;
  return totalDistanceM / Math.max(weeks, 1);
}

/**
 * Column count that packs every course onto one iPhone canvas.
 * Targets nearly square cells so 300–400 runs still read as a mosaic.
 */
export function yearlyMosaicColumnCount(count: number): number {
  if (count <= 0) return 1;

  const mosaicWidth = SHARE_CARD_WIDTH_PX - YEARLY_REPORT_PAD_X_PX * 2;
  const aspect = mosaicWidth / YEARLY_REPORT_MOSAIC_HEIGHT_PX;
  // Floor so cells stay a bit larger and the mosaic fills the phone height
  const cols = Math.floor(Math.sqrt(count * aspect));
  return Math.min(count, Math.max(4, cols));
}

/** Download name for the yearly poster PNG */
export function yearlyReportFilename(from: string, to: string): string {
  return `garmin-running-year-${from}-to-${to}.png`;
}

/** Re-export canvas size so the poster CSS and layout stay on one iPhone frame */
export const YEARLY_REPORT_WIDTH_PX = SHARE_CARD_WIDTH_PX;
export const YEARLY_REPORT_HEIGHT_PX = SHARE_CARD_MIN_HEIGHT_PX;
