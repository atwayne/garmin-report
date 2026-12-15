/** Convert meters to kilometers with one decimal place */
export function formatDistanceKm(meters: number | null | undefined): string {
  if (meters == null || Number.isNaN(meters)) return "—";
  return `${(meters / 1000).toFixed(2)} km`;
}

/** Format seconds as h:mm:ss or mm:ss */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || Number.isNaN(seconds)) return "—";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Format pace seconds-per-km as m:ss /km */
export function formatPace(secondsPerKm: number | null | undefined): string {
  if (secondsPerKm == null || Number.isNaN(secondsPerKm) || secondsPerKm <= 0) {
    return "—";
  }
  const total = Math.round(secondsPerKm);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")} /km`;
}

/** Format a planned pace band; collapses to one value when low ≈ high */
export function formatPaceRange(
  low: number | null | undefined,
  high: number | null | undefined,
): string {
  if (low == null && high == null) return "—";
  if (low == null) return formatPace(high);
  if (high == null) return formatPace(low);
  if (Math.abs(low - high) < 0.5) return formatPace(low);
  return `${formatPace(low).replace(" /km", "")}–${formatPace(high)}`;
}

/** Format heart rate with bpm suffix */
export function formatHr(hr: number | null | undefined): string {
  if (hr == null || Number.isNaN(hr)) return "—";
  return `${Math.round(hr)} bpm`;
}

/** Format calories as a whole number */
export function formatCalories(calories: number | null | undefined): string {
  if (calories == null || Number.isNaN(calories)) return "—";
  return `${Math.round(calories)}`;
}

/** Format elevation meters */
export function formatElevation(meters: number | null | undefined): string {
  if (meters == null || Number.isNaN(meters)) return "—";
  return `${Math.round(meters)} m`;
}

/** Format a YYYY-MM-DD calendar date for display */
export function formatDate(calendarDate: string | null | undefined): string {
  if (!calendarDate) return "—";
  return calendarDate;
}

/**
 * Relative / short calendar label for plan-link option dates.
 * Returns "yesterday" / "today" / "tomorrow", otherwise e.g. "Dec 11".
 */
export function formatPlanDateLabel(
  plannedDate: string,
  today: string,
): string {
  const offset = calendarDayOffset(today, plannedDate);
  if (offset === -1) return "yesterday";
  if (offset === 0) return "today";
  if (offset === 1) return "tomorrow";

  const parts = parseLocalDateParts(plannedDate);
  if (!parts) return plannedDate;
  return `${SHORT_MONTHS[parts.month - 1]} ${parts.day}`;
}

/**
 * Selector option text: `Threshold intervals — today` / `Long run — Dec 11`.
 */
export function formatPlanLinkOptionLabel(
  title: string,
  plannedDate: string,
  today: string,
): string {
  const trimmed = title.trim() || "Untitled plan";
  return `${trimmed} — ${formatPlanDateLabel(plannedDate, today)}`;
}

/** Whole-day difference: target − from (negative when target is earlier) */
function calendarDayOffset(fromIso: string, targetIso: string): number | null {
  const from = parseLocalDateParts(fromIso);
  const target = parseLocalDateParts(targetIso);
  if (!from || !target) return null;
  const fromMs = Date.UTC(from.year, from.month - 1, from.day);
  const targetMs = Date.UTC(target.year, target.month - 1, target.day);
  return Math.round((targetMs - fromMs) / 86_400_000);
}

/** Short axis label from YYYY-MM-DD (e.g. 12-08) */
export function formatShortDate(
  calendarDate: string | null | undefined,
): string {
  if (!calendarDate || calendarDate.length < 10) return "—";
  return calendarDate.slice(5);
}

/** Format sleep seconds as hours with one decimal (e.g. 7.2 h) */
export function formatSleepHours(
  seconds: number | null | undefined,
): string {
  if (seconds == null || Number.isNaN(seconds) || seconds < 0) return "—";
  return `${(seconds / 3600).toFixed(1)} h`;
}

/** Format an HRV millisecond value */
export function formatHrvMs(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${Math.round(value)} ms`;
}

/** Prefer a readable local timestamp when the saved ISO string parses */
export function formatSavedAt(savedAt: string): string {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return savedAt;
  return date.toLocaleString();
}

/** Format a body-battery integer level */
export function formatBodyBattery(
  value: number | null | undefined,
): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${Math.round(value)}`;
}

/** Format a VO₂ max value with one decimal place */
export function formatVo2Max(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return value.toFixed(1);
}

/** Local-date helper: return YYYY-MM-DD for a Date */
export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Preset kinds for the date-range quick actions */
export type QuickRangeKind = "today" | "week" | "month" | "year";

/** Quick-action date ranges using the user's local calendar */
export function getQuickRange(
  kind: QuickRangeKind,
  now: Date = new Date(),
): { from: string; to: string } {
  const today = toLocalDateString(now);

  if (kind === "today") {
    return { from: today, to: today };
  }

  if (kind === "week") {
    // Full Mon–Sun week so upcoming days still appear as empty chart bars
    const start = startOfWeekMonday(now);
    return {
      from: toLocalDateString(start),
      to: toLocalDateString(endOfWeekSunday(now)),
    };
  }

  if (kind === "month") {
    // Full calendar month so future days in the month stay visible as empty bars
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      from: toLocalDateString(start),
      to: toLocalDateString(endOfMonth(now)),
    };
  }

  // Full calendar year so later months stay visible as empty bars
  const start = new Date(now.getFullYear(), 0, 1);
  return {
    from: toLocalDateString(start),
    to: `${now.getFullYear()}-12-31`,
  };
}

/** Sunday (local) of the week containing `date` */
function endOfWeekSunday(date: Date): Date {
  const monday = startOfWeekMonday(date);
  return new Date(
    monday.getFullYear(),
    monday.getMonth(),
    monday.getDate() + 6,
  );
}

/**
 * Shift a quick-range selection by one unit in `direction`.
 * Past and current periods use full days / Mon–Sun weeks / calendar months / years;
 * landing on the current period snaps back to the live "this …" range.
 */
export function shiftQuickRange(
  kind: QuickRangeKind,
  from: string,
  direction: -1 | 1,
  now: Date = new Date(),
): { from: string; to: string } {
  const fromParts = parseLocalDateParts(from);
  if (!fromParts) {
    return getQuickRange(kind, now);
  }

  const anchor = new Date(fromParts.year, fromParts.month - 1, fromParts.day);

  if (kind === "today") {
    anchor.setDate(anchor.getDate() + direction);
    const value = toLocalDateString(anchor);
    return { from: value, to: value };
  }

  if (kind === "week") {
    const monday = startOfWeekMonday(anchor);
    monday.setDate(monday.getDate() + direction * 7);
    const nextFrom = toLocalDateString(monday);
    const current = getQuickRange("week", now);

    // Snap to the live "this week" range when we return to it
    if (nextFrom === current.from) {
      return current;
    }

    return { from: nextFrom, to: toLocalDateString(endOfWeekSunday(monday)) };
  }

  if (kind === "month") {
    const monthStart = new Date(fromParts.year, fromParts.month - 1 + direction, 1);
    const nextFrom = toLocalDateString(monthStart);
    const current = getQuickRange("month", now);

    // Snap to the live "this month" range when we return to it
    if (nextFrom === current.from) {
      return current;
    }

    return {
      from: nextFrom,
      to: toLocalDateString(endOfMonth(monthStart)),
    };
  }

  // Year: full calendar year for both history and the current year
  const year = fromParts.year + direction;
  if (year === now.getFullYear()) {
    return getQuickRange("year", now);
  }

  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

/** Whether prev/next can move from the current range for the active preset */
export function canShiftQuickRange(
  kind: QuickRangeKind,
  from: string,
  direction: -1 | 1,
  now: Date = new Date(),
): boolean {
  // History is unbounded; the future is capped at the live current period
  if (direction === -1) return true;

  const fromParts = parseLocalDateParts(from);
  if (!fromParts) return false;

  const current = getQuickRange(kind, now);

  if (kind === "today") {
    return from < current.from;
  }

  if (kind === "week") {
    const monday = startOfWeekMonday(
      new Date(fromParts.year, fromParts.month - 1, fromParts.day),
    );
    return toLocalDateString(monday) < current.from;
  }

  if (kind === "month") {
    const monthStart = new Date(fromParts.year, fromParts.month - 1, 1);
    return toLocalDateString(monthStart) < current.from;
  }

  return fromParts.year < now.getFullYear();
}

/**
 * Infer which quick-range preset matches `from`/`to`, including past
 * full weeks and full calendar years browsed via prev/next.
 * Also accepts older "period start → today" URLs for the live current period.
 */
export function detectQuickRangeKind(
  from: string,
  to: string,
  now: Date = new Date(),
): QuickRangeKind | null {
  for (const kind of ["today", "week", "month", "year"] as const) {
    const range = getQuickRange(kind, now);
    if (from === range.from && to === range.to) {
      return kind;
    }
  }

  const fromParts = parseLocalDateParts(from);
  const toParts = parseLocalDateParts(to);
  if (!fromParts || !toParts) return null;

  const today = toLocalDateString(now);

  // Any single day uses day-stepping
  if (from === to) {
    return "today";
  }

  // Full calendar year, e.g. 2025-01-01 → 2025-12-31
  if (
    fromParts.year === toParts.year &&
    fromParts.month === 1 &&
    fromParts.day === 1 &&
    toParts.month === 12 &&
    toParts.day === 31
  ) {
    return "year";
  }

  // Live "this year" truncated through today (legacy URLs)
  if (
    from === toLocalDateString(new Date(now.getFullYear(), 0, 1)) &&
    to === today
  ) {
    return "year";
  }

  // Full calendar month, e.g. 2026-11-01 → 2026-11-30
  if (fromParts.day === 1) {
    const monthEndDay = endOfMonth(
      new Date(fromParts.year, fromParts.month - 1, 1),
    ).getDate();
    if (
      toParts.year === fromParts.year &&
      toParts.month === fromParts.month &&
      toParts.day === monthEndDay
    ) {
      return "month";
    }
  }

  // Live "this month" truncated through today (legacy URLs)
  if (
    from === toLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1)) &&
    to === today
  ) {
    return "month";
  }

  // Full Mon–Sun week
  const monday = startOfWeekMonday(
    new Date(fromParts.year, fromParts.month - 1, fromParts.day),
  );
  if (toLocalDateString(monday) === from) {
    const sunday = endOfWeekSunday(monday);
    if (to === toLocalDateString(sunday)) {
      return "week";
    }

    // Live "this week" truncated through today (legacy URLs)
    if (to === today && from === toLocalDateString(startOfWeekMonday(now))) {
      return "week";
    }
  }

  return null;
}

/** 3-letter month names for share titles like "Nov 2026" */
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Monday (local) of the week containing `date` */
function startOfWeekMonday(date: Date): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = result.getDay(); // 0 Sun … 6 Sat
  const offset = day === 0 ? -6 : 1 - day;
  result.setDate(result.getDate() + offset);
  return result;
}

/** Last calendar day of the month containing `date` */
function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

/** Parse YYYY-MM-DD as local calendar parts */
function parseLocalDateParts(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * Guess a friendly share-card title for a selected range.
 * Prefers labels like "This year" / "Year 2025"; falls back to the raw dates.
 */
export function guessShareRangeTitle(
  from: string,
  to: string,
  now: Date = new Date(),
): string {
  const today = toLocalDateString(now);
  const yearStart = toLocalDateString(new Date(now.getFullYear(), 0, 1));
  const yearEnd = `${now.getFullYear()}-12-31`;
  const monthStart = toLocalDateString(
    new Date(now.getFullYear(), now.getMonth(), 1),
  );
  const monthEnd = toLocalDateString(endOfMonth(now));
  const weekStartDate = startOfWeekMonday(now);
  const weekStart = toLocalDateString(weekStartDate);
  const weekEndDate = new Date(
    weekStartDate.getFullYear(),
    weekStartDate.getMonth(),
    weekStartDate.getDate() + 6,
  );
  const weekEnd = toLocalDateString(weekEndDate);

  if (from === today && to === today) {
    return "Today";
  }

  // This week: Monday → today, or the full Mon–Sun week
  if (from === weekStart && (to === today || to === weekEnd)) {
    return "This week";
  }

  // This month: 1st → today, or the full calendar month
  if (from === monthStart && (to === today || to === monthEnd)) {
    return "This month";
  }

  // This year: Jan 1 → today, or the full calendar year
  if (from === yearStart && (to === today || to === yearEnd)) {
    return "This year";
  }

  const fromParts = parseLocalDateParts(from);
  const toParts = parseLocalDateParts(to);

  // Any complete calendar year, e.g. 2025-01-01 → 2025-12-31
  if (
    fromParts &&
    toParts &&
    fromParts.year === toParts.year &&
    fromParts.month === 1 &&
    fromParts.day === 1 &&
    toParts.month === 12 &&
    toParts.day === 31
  ) {
    return `Year ${fromParts.year}`;
  }

  // Any complete Mon–Sun week browsed via prev/next
  if (fromParts && toParts) {
    const monday = startOfWeekMonday(
      new Date(fromParts.year, fromParts.month - 1, fromParts.day),
    );
    if (toLocalDateString(monday) === from) {
      const sunday = endOfWeekSunday(monday);
      if (to === toLocalDateString(sunday)) {
        return `Week of ${SHORT_MONTHS[fromParts.month - 1]} ${fromParts.day}`;
      }
    }
  }

  // Any complete calendar month, e.g. 2026-11-01 → 2026-11-30 → "Nov 2026"
  if (fromParts && toParts && fromParts.day === 1) {
    const monthEndDay = endOfMonth(
      new Date(fromParts.year, fromParts.month - 1, 1),
    ).getDate();
    if (
      toParts.year === fromParts.year &&
      toParts.month === fromParts.month &&
      toParts.day === monthEndDay
    ) {
      return `${SHORT_MONTHS[fromParts.month - 1]} ${fromParts.year}`;
    }
  }

  return `${formatDate(from)} – ${formatDate(to)}`;
}
