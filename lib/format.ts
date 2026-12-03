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

/** Local-date helper: return YYYY-MM-DD for a Date */
export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Quick-action date ranges using the user's local calendar */
export function getQuickRange(
  kind: "today" | "month" | "year",
  now: Date = new Date(),
): { from: string; to: string } {
  const to = toLocalDateString(now);

  if (kind === "today") {
    return { from: to, to };
  }

  if (kind === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toLocalDateString(start), to };
  }

  // This year: Jan 1 through today
  const start = new Date(now.getFullYear(), 0, 1);
  return { from: toLocalDateString(start), to };
}
