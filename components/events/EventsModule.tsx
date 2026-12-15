"use client";

import { useState } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { AddIcon } from "@/components/ui/icons";
import {
  DISTANCE_PRESETS,
  EMPTY_RACE_EVENT_INPUT,
  isRaceEventInputReady,
  type RaceEvent,
  type RaceEventInput,
} from "@/lib/eventTypes";
import { EventForm } from "./EventForm";
import { EventRow } from "./EventRow";
import { toSavePayload, useRaceEvents } from "./useRaceEvents";

type EventsModuleProps = {
  /** Whether Events is the selected home tab (gates event list loads) */
  active: boolean;
};

/**
 * Events module: create and manage upcoming races used by the Plan module.
 * Plan-target events lock date/distance and block deletion.
 */
export function EventsModule({ active }: EventsModuleProps) {
  // Page owns `module` in the URL; Events has no private query keys
  // List loading, error/busy state and save/delete/export handlers
  const {
    events,
    calendarUidNamespace,
    loading,
    error,
    setError,
    busy,
    saveEvent,
    exportEventIcs,
    deleteEvent,
  } = useRaceEvents(active);

  /** null = creating; number = editing that event id */
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<RaceEventInput>({
    ...EMPTY_RACE_EVENT_INPUT,
  });
  /** Which distance preset chip is selected; "custom" when typing freely */
  const [distanceMode, setDistanceMode] = useState<string>("marathon");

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

  /** Close the form and reset the draft */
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

  /** Persist the draft; close the form once the save succeeds */
  function handleSave() {
    void saveEvent(editingId, draft, cancelForm);
  }

  /** Delete an event; close the form if we were editing the deleted row */
  function handleDelete(event: RaceEvent) {
    void deleteEvent(event, () => {
      if (editingId === event.id) cancelForm();
    });
  }

  const editingEvent =
    editingId != null ? events.find((event) => event.id === editingId) : null;
  const locksPlanTarget = editingEvent?.isPlanTarget === true;
  const draftReady = isRaceEventInputReady(toSavePayload(draft));

  if (loading) {
    return (
      <section
        className="panel events-module"
        aria-labelledby="home-module-tab-events"
      >
        <AsyncStatus loading loadingText="Loading events…" />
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
              <AddIcon />
            </button>
          ) : null}
        </div>
      </div>

      <AsyncStatus error={error} errorClassName="events-module__error" />

      {formOpen ? (
        <EventForm
          isEditing={editingId != null}
          locksPlanTarget={locksPlanTarget}
          draft={draft}
          setDraft={setDraft}
          distanceMode={distanceMode}
          onSelectDistancePreset={selectDistancePreset}
          onSelectCustomDistance={() => setDistanceMode("custom")}
          busy={busy}
          draftReady={draftReady}
          onSave={handleSave}
          onCancel={cancelForm}
        />
      ) : null}

      {events.length === 0 && !formOpen ? (
        <AsyncStatus
          empty
          emptyText="No events yet. Add a race to use it as your training plan target."
          className="events-module__empty"
        />
      ) : (
        <ul className="events-list">
          {events.map((event) => (
            <EventRow
              key={event.id}
              event={event}
              busy={busy}
              canExport={Boolean(calendarUidNamespace)}
              onExport={exportEventIcs}
              onEdit={startEdit}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
