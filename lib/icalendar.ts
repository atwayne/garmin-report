/**
 * Minimal RFC 5545 iCalendar helpers for exporting plan workouts and races.
 * Emits date-only VEVENTs with stable UIDs derived from underlying records.
 */

import {
  formatEventDistanceKm,
  type RaceEvent,
} from "@/lib/eventTypes";
import { isPlanRestDay } from "@/lib/planOverview";
import type { PlanDayWorkout } from "@/lib/planTypes";

/** One calendar event ready for serialization */
export type IcalEvent = {
  /** Stable unique id (without @domain); domain comes from namespace */
  uidLocal: string;
  /** SUMMARY text */
  summary: string;
  /** Optional DESCRIPTION body (plain text; newlines preserved) */
  description?: string;
  /** Inclusive start date YYYY-MM-DD */
  startDate: string;
  /** Optional UTC revision stamp (ISO); falls back to now */
  lastModifiedIso?: string | null;
};

/** Escape TEXT values per RFC 5545 */
function escapeIcalText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/** Format a Date as UTC YYYYMMDDTHHMMSSZ */
function formatIcalUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

/** Convert YYYY-MM-DD to YYYYMMDD for VALUE=DATE */
function toIcalDateValue(isoDate: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // Reject impossible calendar dates (e.g. Feb 30)
  const rebuilt = new Date(year, month - 1, day);
  if (
    rebuilt.getFullYear() !== year ||
    rebuilt.getMonth() !== month - 1 ||
    rebuilt.getDate() !== day
  ) {
    return null;
  }
  return `${match[1]}${match[2]}${match[3]}`;
}

/** Exclusive next calendar day after YYYY-MM-DD (for DTEND) */
function nextIsoDate(isoDate: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  date.setDate(date.getDate() + 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Fold a content line so each physical line is ≤ 75 UTF-8 octets.
 * Continuations start with a single space (RFC 5545 §3.1).
 */
function foldIcalLine(line: string): string {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(line);
  if (bytes.length <= 75) return line;

  const decoder = new TextDecoder();
  const parts: string[] = [];
  let offset = 0;
  let first = true;

  while (offset < bytes.length) {
    const budget = first ? 75 : 74; // continuation lines reserve 1 octet for leading space
    let end = Math.min(offset + budget, bytes.length);
    // Do not split a multibyte UTF-8 sequence
    while (end > offset && (bytes[end] & 0xc0) === 0x80) {
      end -= 1;
    }
    if (end === offset) {
      // Safety: advance at least one code unit if somehow stuck
      end = Math.min(offset + 1, bytes.length);
    }
    const chunk = decoder.decode(bytes.slice(offset, end));
    parts.push(first ? chunk : ` ${chunk}`);
    first = false;
    offset = end;
  }

  return parts.join("\r\n");
}

/** Build one VEVENT block (without trailing CRLF after END) */
function serializeVEvent(
  event: IcalEvent,
  namespace: string,
  now: Date,
): string | null {
  const start = toIcalDateValue(event.startDate);
  if (!start) return null;
  const endIso = nextIsoDate(event.startDate);
  const end = endIso ? toIcalDateValue(endIso) : null;
  if (!end) return null;

  const stampSource = event.lastModifiedIso
    ? new Date(event.lastModifiedIso)
    : now;
  const stamp = Number.isNaN(stampSource.getTime())
    ? formatIcalUtcStamp(now)
    : formatIcalUtcStamp(stampSource);

  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.uidLocal}@${namespace}`,
    `DTSTAMP:${formatIcalUtcStamp(now)}`,
    `LAST-MODIFIED:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeIcalText(event.summary)}`,
  ];

  const description = event.description?.trim();
  if (description) {
    lines.push(`DESCRIPTION:${escapeIcalText(description)}`);
  }

  lines.push("END:VEVENT");
  return lines.map(foldIcalLine).join("\r\n");
}

/**
 * Serialize a VCALENDAR document with the given events.
 * Returns null when there are no valid events to export.
 */
export function buildIcalendar(
  events: IcalEvent[],
  namespace: string,
  prodId = "-//Garmin Report//EN",
  now: Date = new Date(),
): string | null {
  const vevents: string[] = [];
  for (const event of events) {
    const block = serializeVEvent(event, namespace, now);
    if (block) vevents.push(block);
  }
  if (vevents.length === 0) return null;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${prodId}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...vevents,
    "END:VCALENDAR",
  ];

  // RFC 5545: CRLF line endings, including a final CRLF
  return `${lines.join("\r\n")}\r\n`;
}

/** Trigger a browser download for an .ics string */
export function downloadIcs(contents: string, filename: string): void {
  const blob = new Blob([contents], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // Revoke after the click has been dispatched
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Compact YYYY-MM-DD → YYYYMMDD for UIDs */
function compactIsoDate(isoDate: string): string {
  return isoDate.replace(/-/g, "");
}

/** Build DESCRIPTION lines for a plan day (omit empty optional fields) */
function planDayDescription(day: PlanDayWorkout): string | undefined {
  const parts: string[] = [];
  if (day.description?.trim()) parts.push(day.description.trim());
  if (day.distanceKm != null && Number.isFinite(day.distanceKm)) {
    parts.push(`Distance: ${day.distanceKm} km`);
  }
  if (day.notes?.trim()) parts.push(day.notes.trim());
  return parts.length > 0 ? parts.join("\n") : undefined;
}

/**
 * True when a plan day can be exported as a future (today or later) workout.
 * Past days, rest days, completed workouts, and missing dates are excluded.
 */
export function canExportPlanDayIcs(
  day: PlanDayWorkout,
  options?: {
    today?: string;
    completedDates?: Iterable<string>;
  },
): boolean {
  return planDayToIcalEvent(day, options) != null;
}

/**
 * Map one plan day to an iCalendar event.
 * Returns null for missing dates, rest days, past days, or completed workouts.
 */
export function planDayToIcalEvent(
  day: PlanDayWorkout,
  options?: {
    today?: string;
    completedDates?: Iterable<string>;
  },
): IcalEvent | null {
  const date = day.date?.trim();
  if (!date) return null;
  if (options?.today && date < options.today) return null;
  if (isPlanRestDay(day)) return null;
  if (options?.completedDates) {
    const completed = new Set(
      [...options.completedDates].map((value) => value.trim()).filter(Boolean),
    );
    if (completed.has(date)) return null;
  }

  const title = day.title?.trim() || day.type?.trim() || "Workout";
  return {
    uidLocal: `plan-day-${compactIsoDate(date)}`,
    summary: title,
    description: planDayDescription(day),
    startDate: date,
  };
}

/** Build DESCRIPTION for a race event (distance + finish goal) */
function raceEventDescription(event: RaceEvent): string {
  const parts = [`Distance: ${formatEventDistanceKm(event.distanceKm)}`];
  if (event.goalType === "time" && event.targetTime?.trim()) {
    parts.push(`Target finish: ${event.targetTime.trim()}`);
  } else {
    parts.push("Goal: finish");
  }
  return parts.join("\n");
}

/** Map one race event to an iCalendar event (null when the date is missing/invalid) */
export function raceEventToIcalEvent(event: RaceEvent): IcalEvent | null {
  const date = event.eventDate?.trim();
  if (!date) return null;
  const name = event.name?.trim() || "Race";
  return {
    uidLocal: `race-${event.id}`,
    summary: name,
    description: raceEventDescription(event),
    startDate: date,
    lastModifiedIso: event.updatedAt,
  };
}

/** Filesystem-safe slug for single-item .ics downloads */
function icsNameSlug(name: string, fallback: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || fallback;
}

/** Clear download filename for a single race event */
export function eventIcsFilename(event: RaceEvent): string {
  const date = event.eventDate?.trim() || "undated";
  return `garmin-race-${date}-${icsNameSlug(event.name ?? "", "race")}.ics`;
}

/** Clear download filename for a single plan day */
export function planDayIcsFilename(day: PlanDayWorkout): string {
  const date = day.date?.trim() || "undated";
  const label = day.title?.trim() || day.type?.trim() || "workout";
  return `garmin-plan-${date}-${icsNameSlug(label, "workout")}.ics`;
}
