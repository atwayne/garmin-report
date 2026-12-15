"use client";

import { DeleteIcon, EditIcon, ExportIcon } from "@/components/ui/icons";
import { formatEventDistanceKm, type RaceEvent } from "@/lib/eventTypes";
import type { RaceEventsBusy } from "./useRaceEvents";

type EventRowProps = {
  event: RaceEvent;
  /** Current mutation state; actions are disabled unless "idle" */
  busy: RaceEventsBusy;
  /** Whether .ics export is available (UID namespace loaded) */
  canExport: boolean;
  onExport: (event: RaceEvent) => void;
  onEdit: (event: RaceEvent) => void;
  onDelete: (event: RaceEvent) => void;
};

/** One race in the events list with export / edit / delete actions */
export function EventRow({
  event,
  busy,
  canExport,
  onExport,
  onEdit,
  onDelete,
}: EventRowProps) {
  return (
    <li className="events-list__item">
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
          disabled={busy !== "idle" || !canExport}
          title={
            !canExport
              ? "Calendar export is not ready yet"
              : "Export this event as .ics"
          }
          aria-label={`Export ${event.name} to iCalendar`}
          onClick={() => onExport(event)}
        >
          <ExportIcon />
        </button>
        <button
          type="button"
          className="events-module__icon-btn"
          disabled={busy !== "idle"}
          title="Edit event"
          aria-label={`Edit ${event.name}`}
          onClick={() => onEdit(event)}
        >
          <EditIcon />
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
          onClick={() => onDelete(event)}
        >
          <DeleteIcon />
        </button>
      </div>
    </li>
  );
}
