"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DISTANCE_PRESETS,
  EMPTY_RACE_EVENT_INPUT,
  formatEventDistanceKm,
  isRaceEventInputReady,
  type EventGoalType,
  type RaceEvent,
  type RaceEventInput,
} from "@/lib/eventTypes";
import type { HomeModuleId } from "@/lib/homeModule";
import {
  buildIcalendar,
  downloadIcs,
  eventIcsFilename,
  raceEventToIcalEvent,
} from "@/lib/icalendar";

/** Shared 16×16 stroke icon props for events action buttons */
const ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  "aria-hidden": true as const,
};

/** Calendar / .ics export glyph */
function ExportIcsIcon() {
  return (
    <svg {...ICON_PROPS}>
      <rect
        x="3"
        y="5"
        width="18"
        height="16"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M3 10h18M8 3v4M16 3v4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Plus glyph for creating an event */
function AddEventIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Pencil glyph for editing an event */
function EditEventIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M12 20h9"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Trash glyph for deleting an event */
function DeleteEventIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M3 6h18M9 6V4h6v2M8 6l1 14h6l1-14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type EventsModuleProps = {
  /** Active home module — used to gate URL sync */
  homeModule: HomeModuleId;
};

/** GET /api/events payload */
type EventsApiResponse = {
  events?: RaceEvent[];
  /** Stable iCalendar UID namespace for this plan database */
  calendarUidNamespace?: string;
  error?: string;
};

/** Normalize HTML time (HH:MM or HH:MM:SS) into H:MM:SS for storage */
function normalizeTargetTime(value: string): string {
  const trimmed = value.trim();
  if (/^\d{1,2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  return trimmed;
}

/** Convert stored H:MM:SS into HH:MM:SS for <input type="time" step="1"> */
function toTimeInputValue(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (!match) return trimmed;
  return `${match[1].padStart(2, "0")}:${match[2]}:${match[3]}`;
}

/** Build a ready-to-save payload from draft form state */
function toSavePayload(draft: RaceEventInput): RaceEventInput {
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

/**
 * Events module: create and manage upcoming races used by the Plan module.
 * Plan-target events lock date/distance and block deletion.
 */
export function EventsModule({ homeModule }: EventsModuleProps) {
  const router = useRouter();
  const formTitleId = useId();

  const [events, setEvents] = useState<RaceEvent[]>([]);
  const [calendarUidNamespace, setCalendarUidNamespace] = useState<string | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"idle" | "saving" | "deleting" | "exporting">(
    "idle",
  );

  /** null = creating; number = editing that event id */
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<RaceEventInput>({
    ...EMPTY_RACE_EVENT_INPUT,
  });
  /** Which distance preset chip is selected; "custom" when typing freely */
  const [distanceMode, setDistanceMode] = useState<string>("marathon");

  // Keep module=events in the address bar while Events is the active tab
  useEffect(() => {
    if (homeModule !== "events") return;
    router.replace("/?module=events", { scroll: false });
  }, [homeModule, router]);

  /** Fetch the full event list from SQLite (used on mount and after saves) */
  async function refreshEvents() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/events");
      const data = (await response.json()) as EventsApiResponse;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load events");
      }
      setEvents(data.events ?? []);
      setCalendarUidNamespace(data.calendarUidNamespace?.trim() || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load events");
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }

  // Load events once on mount (async work lives inside the effect)
  useEffect(() => {
    let cancelled = false;

    async function loadEvents() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/events");
        const data = (await response.json()) as EventsApiResponse;
        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load events");
        }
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
  }, []);

  /** Open the form for a new race */
  function startCreate() {
    setEditingId(null);
    setDraft({ ...EMPTY_RACE_EVENT_INPUT });
    setDistanceMode("marathon");
    setFormOpen(true);
    setError(null);
  }

  /** Open the form populated from an existing event */
  function startEdit(event: RaceEvent) {
    setEditingId(event.id);
    setDraft({
      name: event.name,
      eventDate: event.eventDate,
      distanceKm: event.distanceKm,
      goalType: event.goalType,
      targetTime: event.targetTime ?? "",
    });
    // Match a preset chip when the stored km lines up
    const preset = DISTANCE_PRESETS.find(
      (entry) => Math.abs(entry.km - event.distanceKm) < 0.001,
    );
    setDistanceMode(preset?.id ?? "custom");
    setFormOpen(true);
    setError(null);
  }

  function cancelForm() {
    setFormOpen(false);
    setEditingId(null);
    setDraft({ ...EMPTY_RACE_EVENT_INPUT });
  }

  /** Apply a distance preset chip or switch to custom input */
  function selectDistancePreset(presetId: string, km: number) {
    setDistanceMode(presetId);
    setDraft((prev) => ({ ...prev, distanceKm: km }));
  }

  async function handleSave() {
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
      cancelForm();
      await refreshEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save event");
    } finally {
      setBusy("idle");
    }
  }

  /** Download one race as a standard .ics calendar file */
  function handleExportEventIcs(event: RaceEvent) {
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

  async function handleDelete(event: RaceEvent) {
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
      // Close the form if we were editing the deleted row
      if (editingId === event.id) cancelForm();
      await refreshEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete event");
    } finally {
      setBusy("idle");
    }
  }

  const editingEvent =
    editingId != null ? events.find((event) => event.id === editingId) : null;
  const locksPlanTarget = editingEvent?.isPlanTarget === true;
  const savePayload = toSavePayload(draft);
  const draftReady = isRaceEventInputReady(savePayload);

  if (loading) {
    return (
      <section
        className="panel events-module"
        aria-labelledby="home-module-tab-events"
      >
        <p className="muted">Loading events…</p>
      </section>
    );
  }

  return (
    <section
      className="panel events-module"
      aria-labelledby="home-module-tab-events"
    >
      <div className="events-module__header">
        <div>
          <h2 className="events-module__title">Events</h2>
          <p className="events-module__copy muted">
            Track upcoming races and use them as the target when building a
            training plan.
          </p>
        </div>
        <div className="events-module__header-actions">
          {!formOpen ? (
            <button
              type="button"
              className="events-module__icon-btn events-module__icon-btn--primary"
              onClick={startCreate}
              disabled={busy !== "idle"}
              title="Add event"
              aria-label="Add event"
            >
              <AddEventIcon />
            </button>
          ) : null}
        </div>
      </div>

      {error ? <p className="error events-module__error">{error}</p> : null}

      {formOpen ? (
        <div className="events-form" role="form" aria-labelledby={formTitleId}>
          <h3 id={formTitleId} className="events-form__title">
            {editingId != null ? "Edit event" : "New event"}
          </h3>
          {locksPlanTarget ? (
            <p className="events-form__lock muted">
              This event is the plan target — date and distance are locked. You
              can still update the name and target time.
            </p>
          ) : null}

          <label className="events-form__field">
            <span className="events-form__label">Name</span>
            <input
              className="events-form__input"
              type="text"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              placeholder="Wuxi Marathon"
              value={draft.name}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, name: event.target.value }))
              }
            />
          </label>

          <label className="events-form__field">
            <span className="events-form__label">Date</span>
            <input
              className="events-form__input events-form__input--date"
              type="date"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              value={draft.eventDate}
              disabled={locksPlanTarget}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  eventDate: event.target.value,
                }))
              }
            />
          </label>

          <div className="events-form__field">
            <span className="events-form__label">Distance</span>
            <div className="events-form__presets" role="group" aria-label="Distance presets">
              {DISTANCE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={
                    distanceMode === preset.id
                      ? "events-form__preset events-form__preset--active"
                      : "events-form__preset"
                  }
                  disabled={locksPlanTarget}
                  onClick={() => selectDistancePreset(preset.id, preset.km)}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                className={
                  distanceMode === "custom"
                    ? "events-form__preset events-form__preset--active"
                    : "events-form__preset"
                }
                disabled={locksPlanTarget}
                onClick={() => setDistanceMode("custom")}
              >
                Custom
              </button>
            </div>
            {distanceMode === "custom" ? (
              <label className="events-form__custom-distance">
                <span className="events-form__label">Custom (km)</span>
                <input
                  className="events-form__input events-form__input--distance"
                  type="number"
                  // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                  suppressHydrationWarning
                  min={0.1}
                  step={0.1}
                  placeholder="km"
                  disabled={locksPlanTarget}
                  value={Number.isFinite(draft.distanceKm) ? draft.distanceKm : ""}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      distanceKm: Number.isFinite(value) ? value : Number.NaN,
                    }));
                  }}
                />
              </label>
            ) : (
              <p className="events-form__distance-readout muted">
                {formatEventDistanceKm(draft.distanceKm)}
                {DISTANCE_PRESETS.some(
                  (preset) => Math.abs(preset.km - draft.distanceKm) < 0.001,
                )
                  ? ` · ${draft.distanceKm} km`
                  : ""}
              </p>
            )}
          </div>

          <fieldset className="events-form__fieldset">
            <legend className="events-form__label">Goal</legend>
            <label className="events-form__radio">
              <input
                type="radio"
                name="event-goal-type"
                // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                suppressHydrationWarning
                checked={draft.goalType === "time"}
                onChange={() =>
                  setDraft((prev) => ({
                    ...prev,
                    goalType: "time" satisfies EventGoalType,
                    targetTime: prev.targetTime || "",
                  }))
                }
              />
              <span>Finish with a target time</span>
            </label>
            {draft.goalType === "time" ? (
              <label className="events-form__field events-form__field--indent">
                <span className="events-form__label">Target time</span>
                <input
                  className="events-form__input events-form__input--time"
                  type="time"
                  // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                  suppressHydrationWarning
                  step={1}
                  value={toTimeInputValue(draft.targetTime)}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      targetTime: event.target.value,
                    }))
                  }
                />
              </label>
            ) : null}
            <label className="events-form__radio">
              <input
                type="radio"
                name="event-goal-type"
                // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                suppressHydrationWarning
                checked={draft.goalType === "finish"}
                onChange={() =>
                  setDraft((prev) => ({
                    ...prev,
                    goalType: "finish",
                    targetTime: null,
                  }))
                }
              />
              <span>Finish (no target time)</span>
            </label>
          </fieldset>

          <div className="events-form__actions">
            <button
              type="button"
              className="btn btn--active"
              disabled={busy !== "idle" || !draftReady}
              onClick={() => void handleSave()}
            >
              {busy === "saving" ? "Saving…" : "Save event"}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy !== "idle"}
              onClick={cancelForm}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {events.length === 0 && !formOpen ? (
        <p className="events-module__empty muted">
          No events yet. Add a race to use it as your training plan target.
        </p>
      ) : (
        <ul className="events-list">
          {events.map((event) => (
            <li key={event.id} className="events-list__item">
              <div className="events-list__body">
                <div className="events-list__title-row">
                  <h3 className="events-list__name">{event.name}</h3>
                  {event.isPlanTarget ? (
                    <span className="events-list__badge">Plan target</span>
                  ) : null}
                </div>
                <p className="events-list__meta muted">
                  {event.eventDate} · {formatEventDistanceKm(event.distanceKm)}
                  {" · "}
                  {event.goalType === "time" && event.targetTime
                    ? `target ${event.targetTime}`
                    : "finish"}
                </p>
              </div>
              <div className="events-list__actions">
                <button
                  type="button"
                  className="events-module__icon-btn"
                  disabled={busy !== "idle" || !calendarUidNamespace}
                  title={
                    !calendarUidNamespace
                      ? "Calendar export is not ready yet"
                      : "Export this event as .ics"
                  }
                  aria-label={`Export ${event.name} to iCalendar`}
                  onClick={() => handleExportEventIcs(event)}
                >
                  <ExportIcsIcon />
                </button>
                <button
                  type="button"
                  className="events-module__icon-btn"
                  disabled={busy !== "idle"}
                  title="Edit event"
                  aria-label={`Edit ${event.name}`}
                  onClick={() => startEdit(event)}
                >
                  <EditEventIcon />
                </button>
                <button
                  type="button"
                  className="events-module__icon-btn"
                  disabled={busy !== "idle" || event.isPlanTarget}
                  title={
                    event.isPlanTarget
                      ? "Unlink this event from the plan before deleting"
                      : "Delete event"
                  }
                  aria-label={
                    event.isPlanTarget
                      ? `Cannot delete ${event.name} while it is the plan target`
                      : `Delete ${event.name}`
                  }
                  onClick={() => void handleDelete(event)}
                >
                  <DeleteEventIcon />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
