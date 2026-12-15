"use client";

import { useEffect, useState } from "react";
import {
  isRaceEventInputReady,
  type RaceEvent,
  type RaceEventInput,
} from "@/lib/eventTypes";
import {
  buildIcalendar,
  downloadIcs,
  eventIcsFilename,
  raceEventToIcalEvent,
} from "@/lib/icalendar";

/** GET /api/events payload */
type EventsApiResponse = {
  events?: RaceEvent[];
  /** Stable iCalendar UID namespace for this plan database */
  calendarUidNamespace?: string;
  error?: string;
};

/** In-flight mutation state; "idle" means the UI can accept new actions */
export type RaceEventsBusy = "idle" | "saving" | "deleting" | "exporting";

/** Normalize HTML time (HH:MM or HH:MM:SS) into H:MM:SS for storage */
function normalizeTargetTime(value: string): string {
  const trimmed = value.trim();
  if (/^\d{1,2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  return trimmed;
}

/** Build a ready-to-save payload from draft form state */
export function toSavePayload(draft: RaceEventInput): RaceEventInput {
  const goalType = draft.goalType;
  return {
    name: draft.name.trim(),
    eventDate: draft.eventDate.trim(),
    distanceKm: draft.distanceKm,
    goalType,
    targetTime:
      goalType === "time"
        ? normalizeTargetTime(draft.targetTime ?? "")
        : null,
  };
}

/** Fetch the event list payload from SQLite; throws with the API error message */
async function fetchEventsPayload(): Promise<EventsApiResponse> {
  const response = await fetch("/api/events");
  const data = (await response.json()) as EventsApiResponse;
  if (!response.ok) {
    throw new Error(data.error ?? "Failed to load events");
  }
  return data;
}

/**
 * Owns race event list loading/refresh, error + busy state, and the
 * save / delete / .ics export handlers. Form UI state stays with the caller.
 */
export function useRaceEvents(active: boolean) {
  const [events, setEvents] = useState<RaceEvent[]>([]);
  const [calendarUidNamespace, setCalendarUidNamespace] = useState<string | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<RaceEventsBusy>("idle");

  /** Fetch the full event list from SQLite (used after saves while visible) */
  async function refreshEvents() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchEventsPayload();
      setEvents(data.events ?? []);
      setCalendarUidNamespace(data.calendarUidNamespace?.trim() || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load events");
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }

  // Load events when the tab is visible (and again when returning to it)
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function loadEvents() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchEventsPayload();
        if (cancelled) return;
        setEvents(data.events ?? []);
        setCalendarUidNamespace(data.calendarUidNamespace?.trim() || null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load events");
        setEvents([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadEvents();
    return () => {
      cancelled = true;
    };
  }, [active]);

  /**
   * Create (editingId null) or update an event from the draft, then refresh.
   * `onSaved` runs after a successful save, before the list refresh.
   */
  async function saveEvent(
    editingId: number | null,
    draft: RaceEventInput,
    onSaved: () => void,
  ) {
    const payload = toSavePayload(draft);
    if (!isRaceEventInputReady(payload)) return;

    setBusy("saving");
    setError(null);
    try {
      const isEdit = editingId != null;
      const response = await fetch(
        isEdit ? `/api/events/${editingId}` : "/api/events",
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await response.json()) as {
        event?: RaceEvent;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save event");
      }
      onSaved();
      await refreshEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save event");
    } finally {
      setBusy("idle");
    }
  }

  /** Download one race as a standard .ics calendar file */
  function exportEventIcs(event: RaceEvent) {
    const icalEvent = raceEventToIcalEvent(event);
    if (!icalEvent) {
      setError("This event has no valid date to export");
      return;
    }
    if (!calendarUidNamespace) {
      setError("Calendar export is not ready yet — reload and try again");
      return;
    }

    setBusy("exporting");
    setError(null);
    try {
      const ics = buildIcalendar([icalEvent], calendarUidNamespace);
      if (!ics) {
        setError("Failed to build calendar export");
        return;
      }
      downloadIcs(ics, eventIcsFilename(event));
    } finally {
      setBusy("idle");
    }
  }

  /**
   * Confirm and delete an event (plan targets are protected), then refresh.
   * `onDeleted` runs after a successful delete, before the list refresh.
   */
  async function deleteEvent(event: RaceEvent, onDeleted: () => void) {
    if (event.isPlanTarget) return;
    const confirmed = window.confirm(
      `Delete “${event.name}” on ${event.eventDate}? This cannot be undone.`,
    );
    if (!confirmed) return;

    setBusy("deleting");
    setError(null);
    try {
      const response = await fetch(`/api/events/${event.id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to delete event");
      }
      onDeleted();
      await refreshEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete event");
    } finally {
      setBusy("idle");
    }
  }

  return {
    events,
    calendarUidNamespace,
    loading,
    error,
    setError,
    busy,
    saveEvent,
    exportEventIcs,
    deleteEvent,
  };
}
