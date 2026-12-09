import type Database from "better-sqlite3";
import { getPlanDb } from "@/lib/planDb";
import {
  isEventGoalType,
  isRaceEventInputReady,
  type RaceEvent,
  type RaceEventInput,
} from "@/lib/eventTypes";

/** Row shape for the events table */
type EventRow = {
  id: number;
  name: string;
  event_date: string;
  distance_km: number;
  goal_type: string;
  target_time: string | null;
  created_at: string;
  updated_at: string;
};

/** Read the plan's linked target event id (null when unset) */
export function getPlanTargetEventId(): number | null {
  const db = getPlanDb();
  const row = db
    .prepare("SELECT event_id FROM plan_state WHERE id = 1")
    .get() as { event_id: number | null } | undefined;
  return row?.event_id ?? null;
}

/** Map a DB row into the shared RaceEvent type */
function mapEventRow(row: EventRow, planTargetId: number | null): RaceEvent {
  const goalType = isEventGoalType(row.goal_type) ? row.goal_type : "finish";
  return {
    id: row.id,
    name: row.name ?? "",
    eventDate: row.event_date ?? "",
    distanceKm: row.distance_km,
    goalType,
    targetTime:
      goalType === "time" && row.target_time?.trim()
        ? row.target_time.trim()
        : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isPlanTarget: planTargetId != null && row.id === planTargetId,
  };
}

/** Normalize create/update payload before writing */
function normalizeInput(input: RaceEventInput): RaceEventInput {
  const goalType = input.goalType;
  const targetTime =
    goalType === "time" && input.targetTime?.trim()
      ? input.targetTime.trim()
      : null;
  return {
    name: input.name.trim(),
    eventDate: input.eventDate.trim(),
    distanceKm: input.distanceKm,
    goalType,
    targetTime,
  };
}

/** Load every race event, soonest first; marks the plan target when linked */
export function listRaceEvents(): RaceEvent[] {
  const db = getPlanDb();
  const planTargetId = getPlanTargetEventId();
  const rows = db
    .prepare(
      `SELECT id, name, event_date, distance_km, goal_type, target_time,
              created_at, updated_at
       FROM events
       ORDER BY event_date ASC, id ASC`,
    )
    .all() as EventRow[];

  return rows.map((row) => mapEventRow(row, planTargetId));
}

/** Load one event by id, or null when missing */
export function getRaceEvent(eventId: number): RaceEvent | null {
  const db = getPlanDb();
  const planTargetId = getPlanTargetEventId();
  const row = db
    .prepare(
      `SELECT id, name, event_date, distance_km, goal_type, target_time,
              created_at, updated_at
       FROM events
       WHERE id = ?`,
    )
    .get(eventId) as EventRow | undefined;

  return row ? mapEventRow(row, planTargetId) : null;
}

/** Insert a new race event and return the persisted row */
export function createRaceEvent(input: RaceEventInput): RaceEvent {
  const normalized = normalizeInput(input);
  if (!isRaceEventInputReady(normalized)) {
    throw new Error(
      "Event needs a name, YYYY-MM-DD date, distance, and a valid goal",
    );
  }

  const db = getPlanDb();
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO events (
         name, event_date, distance_km, goal_type, target_time,
         created_at, updated_at
       ) VALUES (
         @name, @eventDate, @distanceKm, @goalType, @targetTime,
         @createdAt, @updatedAt
       )`,
    )
    .run({
      name: normalized.name,
      eventDate: normalized.eventDate,
      distanceKm: normalized.distanceKm,
      goalType: normalized.goalType,
      targetTime: normalized.targetTime,
      createdAt: now,
      updatedAt: now,
    });

  const created = getRaceEvent(Number(result.lastInsertRowid));
  if (!created) throw new Error("Failed to load created event");
  return created;
}

/**
 * Update an event. When it is the plan target, date and distance are locked;
 * name, goal type, and target time may still change.
 * Syncs denormalized plan_state goal fields when linked.
 */
export function updateRaceEvent(
  eventId: number,
  input: RaceEventInput,
): RaceEvent {
  const existing = getRaceEvent(eventId);
  if (!existing) {
    throw new Error("Event not found");
  }

  const normalized = normalizeInput(input);
  if (!isRaceEventInputReady(normalized)) {
    throw new Error(
      "Event needs a name, YYYY-MM-DD date, distance, and a valid goal",
    );
  }

  // Plan target: date + distance stay fixed so the training cycle stays coherent
  if (existing.isPlanTarget) {
    if (normalized.eventDate !== existing.eventDate) {
      throw new Error(
        "This event is the plan target — its date cannot be changed",
      );
    }
    if (Math.abs(normalized.distanceKm - existing.distanceKm) > 0.0001) {
      throw new Error(
        "This event is the plan target — its distance cannot be changed",
      );
    }
  }

  const db = getPlanDb();
  const updatedAt = new Date().toISOString();

  // Keep plan_state denormalized goal fields in sync when this is the target
  const persist = db.transaction(() => {
    db.prepare(
      `UPDATE events
       SET name = @name,
           event_date = @eventDate,
           distance_km = @distanceKm,
           goal_type = @goalType,
           target_time = @targetTime,
           updated_at = @updatedAt
       WHERE id = @id`,
    ).run({
      id: eventId,
      name: normalized.name,
      eventDate: normalized.eventDate,
      distanceKm: normalized.distanceKm,
      goalType: normalized.goalType,
      targetTime: normalized.targetTime,
      updatedAt,
    });

    if (existing.isPlanTarget) {
      syncPlanStateFromEvent(db, {
        eventId,
        name: normalized.name,
        eventDate: normalized.eventDate,
        distanceKm: normalized.distanceKm,
        goalType: normalized.goalType,
        targetTime: normalized.targetTime,
        updatedAt,
      });
    }
  });

  persist();

  const updated = getRaceEvent(eventId);
  if (!updated) throw new Error("Failed to load updated event");
  return updated;
}

/**
 * Delete an event. Blocked when it is the training plan's target race.
 */
export function deleteRaceEvent(eventId: number): void {
  const existing = getRaceEvent(eventId);
  if (!existing) {
    throw new Error("Event not found");
  }
  if (existing.isPlanTarget) {
    throw new Error(
      "This event is the plan target — unlink it from the plan before deleting",
    );
  }

  const db = getPlanDb();
  db.prepare("DELETE FROM events WHERE id = ?").run(eventId);
}

/** Copy linked event fields onto the singleton plan_state row */
function syncPlanStateFromEvent(
  db: Database.Database,
  fields: {
    eventId: number;
    name: string;
    eventDate: string;
    distanceKm: number;
    goalType: string;
    targetTime: string | null;
    updatedAt: string;
  },
): void {
  db.prepare(
    `UPDATE plan_state
     SET event_id = @eventId,
         event_name = @name,
         event_date = @eventDate,
         event_distance_km = @distanceKm,
         event_goal_type = @goalType,
         target_time = @targetTime,
         updated_at = @updatedAt
     WHERE id = 1`,
  ).run({
    eventId: fields.eventId,
    name: fields.name,
    eventDate: fields.eventDate,
    distanceKm: fields.distanceKm,
    goalType: fields.goalType,
    targetTime: fields.targetTime ?? "",
    updatedAt: fields.updatedAt,
  });
}
