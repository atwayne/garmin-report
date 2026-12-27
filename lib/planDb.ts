import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import {
  coachChatSessionTitleFromMessage,
  COACH_CHAT_SESSION_DEFAULT_TITLE,
} from "@/lib/coachChatTypes";
import { resolveGarminDataRoot } from "@/lib/coachStorage";
import { migrateLlmLogsTable } from "@/lib/llmLogMigrate";
import {
  EMPTY_PLAN_GOAL,
  EMPTY_PLAN_PREFERENCES,
  WORKOUT_PLAN_LINK_WINDOW,
  isWeekday,
  resolveAgentInstruction,
  type PlanDayWorkout,
  type PlanGoal,
  type PlanMessage,
  type PlanPreferences,
  type SavedTrainingPlan,
  type StructuredTrainingPlan,
  type Weekday,
  type WorkoutPlanLink,
} from "@/lib/planTypes";

// Re-export types used by callers that only import the DB module
export type {
  PlanDayWorkout,
  PlanGoal,
  PlanMessage,
  PlanPreferences,
  SavedTrainingPlan,
  StructuredTrainingPlan,
} from "@/lib/planTypes";

/** Filename for the writable training-plan database next to garmin.db */
const PLAN_DB_FILENAME = "training_plan.db";

/** Inclusive length of the rolling upcoming-days UI / LLM window */
const UPCOMING_DAYS_WINDOW = 7;

// Reuse one writable connection across hot reloads
const globalForPlanDb = globalThis as unknown as {
  trainingPlanDb?: Database.Database;
};

/** Absolute path to training_plan.db beside the Garmin export */
export function resolvePlanDbPath(): string {
  return path.join(resolveGarminDataRoot(), PLAN_DB_FILENAME);
}

/** Ensure parent dir exists and open (or reuse) the writable plan DB */
export function getPlanDb(): Database.Database {
  if (globalForPlanDb.trainingPlanDb) {
    return globalForPlanDb.trainingPlanDb;
  }

  const dbPath = resolvePlanDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  // DELETE journaling keeps committed data in training_plan.db only (no -wal/-shm).
  // WAL is a poor fit when this file is synced elsewhere without the sidecars.
  db.pragma("journal_mode = DELETE");
  migratePlanDb(db);

  globalForPlanDb.trainingPlanDb = db;
  return db;
}

/** Local calendar date as YYYY-MM-DD (kept here to avoid circular imports) */
function localIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Shift a YYYY-MM-DD date by a whole number of calendar days */
function shiftIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return localIsoDate(date);
}

/**
 * Expand an existing coach_messages table so Ask Coach can persist tool steps.
 * SQLite cannot ALTER a CHECK constraint, so older DBs are rebuilt in place.
 */
function migrateCoachMessagesTable(db: Database.Database): void {
  const table = db
    .prepare(
      `SELECT sql FROM sqlite_master
       WHERE type = 'table' AND name = 'coach_messages'`,
    )
    .get() as { sql: string } | undefined;
  if (!table) return;

  const columns = db.prepare("PRAGMA table_info(coach_messages)").all() as Array<{
    name: string;
  }>;
  const hasToolName = columns.some((entry) => entry.name === "tool_name");
  const hasSessionId = columns.some((entry) => entry.name === "session_id");
  const allowsToolRole = table.sql.includes("'tool'");

  if (allowsToolRole && hasToolName) return;

  // Role already allows tool, but the name column is missing
  if (allowsToolRole && !hasToolName) {
    db.exec("ALTER TABLE coach_messages ADD COLUMN tool_name TEXT");
    return;
  }

  db.exec(`
    CREATE TABLE coach_messages_migrated (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
      content TEXT NOT NULL,
      reasoning_content TEXT,
      model TEXT,
      tool_name TEXT,
      session_id INTEGER,
      created_at TEXT NOT NULL
    );
    INSERT INTO coach_messages_migrated (
      id, role, content, reasoning_content, model, tool_name, session_id, created_at
    )
    SELECT
      id, role, content, reasoning_content, model,
      ${hasToolName ? "tool_name" : "NULL"},
      ${hasSessionId ? "session_id" : "NULL"},
      created_at
    FROM coach_messages;
    DROP TABLE coach_messages;
    ALTER TABLE coach_messages_migrated RENAME TO coach_messages;
  `);
}

/**
 * Attach Ask Coach turns to conversation sessions.
 * Existing pre-session threads become one recovered session so history is kept.
 */
function migrateCoachChatSessions(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS coach_chat_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const columns = db.prepare("PRAGMA table_info(coach_messages)").all() as Array<{
    name: string;
  }>;
  if (!columns.some((entry) => entry.name === "session_id")) {
    db.exec("ALTER TABLE coach_messages ADD COLUMN session_id INTEGER");
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_coach_messages_session_id
      ON coach_messages(session_id);
  `);

  const orphanCount = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM coach_messages WHERE session_id IS NULL`,
      )
      .get() as { c: number }
  ).c;
  if (orphanCount === 0) return;

  // Recover the first athlete question as the session title when possible
  const firstUser = db
    .prepare(
      `SELECT content FROM coach_messages
       WHERE session_id IS NULL AND role = 'user'
       ORDER BY id ASC
       LIMIT 1`,
    )
    .get() as { content: string } | undefined;
  const bounds = db
    .prepare(
      `SELECT MIN(created_at) AS created_at, MAX(created_at) AS updated_at
       FROM coach_messages
       WHERE session_id IS NULL`,
    )
    .get() as { created_at: string | null; updated_at: string | null };

  const now = new Date().toISOString();
  const title = firstUser?.content
    ? coachChatSessionTitleFromMessage(firstUser.content)
    : COACH_CHAT_SESSION_DEFAULT_TITLE;
  const createdAt = bounds.created_at ?? now;
  const updatedAt = bounds.updated_at ?? createdAt;

  const insert = db
    .prepare(
      `INSERT INTO coach_chat_sessions (title, created_at, updated_at)
       VALUES (@title, @createdAt, @updatedAt)`,
    )
    .run({ title, createdAt, updatedAt });
  db.prepare(
    `UPDATE coach_messages SET session_id = @sessionId WHERE session_id IS NULL`,
  ).run({ sessionId: Number(insert.lastInsertRowid) });
}

/** Add a column when an older training_plan.db is missing it */
function ensurePlanStateColumn(
  db: Database.Database,
  column: string,
  definition: string,
): void {
  const columns = db.prepare("PRAGMA table_info(plan_state)").all() as Array<{
    name: string;
  }>;
  if (columns.some((entry) => entry.name === column)) return;
  db.exec(`ALTER TABLE plan_state ADD COLUMN ${column} ${definition}`);
}

/**
 * One-time: promote a legacy freeform plan goal into an Events row and link it.
 * Keeps existing athletes from losing their race goal after the Events refactor.
 */
function seedLegacyPlanGoalAsEvent(db: Database.Database): void {
  const row = db
    .prepare(
      `SELECT event_id, event_name, event_date, target_time,
              event_distance_km, event_goal_type
       FROM plan_state WHERE id = 1`,
    )
    .get() as
    | {
        event_id: number | null;
        event_name: string;
        event_date: string;
        target_time: string;
        event_distance_km: number | null;
        event_goal_type: string | null;
      }
    | undefined;

  if (!row) return;
  // Already linked to an Events module row
  if (row.event_id != null) return;

  const name = row.event_name?.trim() ?? "";
  const eventDate = row.event_date?.trim() ?? "";
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return;

  const targetTime = row.target_time?.trim() ?? "";
  const hasTime = /^\d{1,2}:\d{2}:\d{2}$/.test(targetTime);
  const goalType =
    row.event_goal_type === "finish" || row.event_goal_type === "time"
      ? row.event_goal_type
      : hasTime
        ? "time"
        : "finish";
  // Legacy goals had no distance; default to marathon so the linked event is usable
  const distanceKm =
    row.event_distance_km != null && row.event_distance_km > 0
      ? row.event_distance_km
      : 42.195;
  const now = new Date().toISOString();

  const insert = db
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
      name,
      eventDate,
      distanceKm,
      goalType,
      targetTime: goalType === "time" ? targetTime : null,
      createdAt: now,
      updatedAt: now,
    });

  const eventId = Number(insert.lastInsertRowid);
  db.prepare(
    `UPDATE plan_state
     SET event_id = @eventId,
         event_distance_km = @distanceKm,
         event_goal_type = @goalType,
         target_time = @targetTime,
         updated_at = @updatedAt
     WHERE id = 1`,
  ).run({
    eventId,
    distanceKm,
    goalType,
    targetTime: goalType === "time" ? targetTime : "",
    updatedAt: now,
  });
}

/**
 * One-time backfill: copy upcomingDays from plan_json into plan_days when
 * the date-keyed table is empty so existing prescriptions are not lost.
 */
function seedPlanDaysFromPlanJson(db: Database.Database): void {
  const countRow = db
    .prepare("SELECT COUNT(*) AS count FROM plan_days")
    .get() as { count: number };
  if (countRow.count > 0) return;

  const state = db
    .prepare("SELECT plan_json FROM plan_state WHERE id = 1")
    .get() as { plan_json: string | null } | undefined;
  const plan = parsePlanJson(state?.plan_json ?? null);
  if (!plan?.upcomingDays.length) return;

  upsertPlanDaysWithDb(db, plan.upcomingDays);
}

/** Create singleton plan + message + date-keyed day tables when missing */
function migratePlanDb(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS plan_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      event_name TEXT NOT NULL DEFAULT '',
      event_date TEXT NOT NULL DEFAULT '',
      target_time TEXT NOT NULL DEFAULT '',
      training_days_json TEXT NOT NULL DEFAULT '[]',
      long_run_day TEXT,
      weekly_mileage_min_km REAL,
      weekly_mileage_max_km REAL,
      agent_instruction TEXT,
      plan_json TEXT,
      model TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS plan_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- Ask Coach conversation sessions the athlete can reopen from the chat sidebar
    CREATE TABLE IF NOT EXISTS coach_chat_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Ask Coach conversation thread, including tool-loop steps shown in chat
    CREATE TABLE IF NOT EXISTS coach_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
      content TEXT NOT NULL,
      reasoning_content TEXT,
      model TEXT,
      tool_name TEXT,
      session_id INTEGER,
      created_at TEXT NOT NULL
    );

    -- LLM audit index; full request/response bodies live under garmin-data/llm-logs/
    CREATE TABLE IF NOT EXISTS llm_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL CHECK (source IN ('plan', 'coach')),
      model TEXT,
      created_at TEXT NOT NULL,
      body_path TEXT,
      request_bytes INTEGER NOT NULL DEFAULT 0,
      response_bytes INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      new_memory_count INTEGER NOT NULL DEFAULT 0,
      deleted_memory_count INTEGER NOT NULL DEFAULT 0,
      request_prev_id INTEGER
    );

    -- Durable per-date prescriptions (survive rolling 7-day window advances)
    CREATE TABLE IF NOT EXISTS plan_days (
      planned_date TEXT PRIMARY KEY,
      day_of_week TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      distance_km REAL,
      notes TEXT,
      updated_at TEXT NOT NULL
    );

    -- Athlete notes attached to individual Garmin activities (coach context)
    CREATE TABLE IF NOT EXISTS activity_notes (
      activity_id INTEGER PRIMARY KEY,
      note TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Manual link from a recorded activity to a scheduled plan_days row
    CREATE TABLE IF NOT EXISTS activity_plan_links (
      activity_id INTEGER PRIMARY KEY,
      planned_date TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Race events managed in the Events module (plan goal links via event_id)
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      event_date TEXT NOT NULL,
      distance_km REAL NOT NULL,
      goal_type TEXT NOT NULL CHECK (goal_type IN ('time', 'finish')),
      target_time TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Athlete-defined workout tags (case-insensitive uniqueness via name_normalized)
    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_normalized TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    -- Junction table so workouts can be filtered by tag efficiently
    CREATE TABLE IF NOT EXISTS activity_tags (
      activity_id INTEGER NOT NULL,
      tag_id INTEGER NOT NULL REFERENCES tags(id),
      created_at TEXT NOT NULL,
      PRIMARY KEY (activity_id, tag_id)
    );

    CREATE INDEX IF NOT EXISTS idx_activity_tags_tag_id
      ON activity_tags(tag_id);
    CREATE INDEX IF NOT EXISTS idx_activity_tags_activity_id
      ON activity_tags(activity_id);

    -- Independent weekly / monthly running distance goals (issue #19)
    CREATE TABLE IF NOT EXISTS distance_goals (
      period_kind TEXT NOT NULL CHECK (period_kind IN ('week', 'month')),
      period_start TEXT NOT NULL,
      target_distance_m REAL NOT NULL CHECK (target_distance_m > 0),
      updated_at TEXT NOT NULL,
      PRIMARY KEY (period_kind, period_start)
    );

    -- LLM-generated training memories for the desktop Coach page (issue #25)
    CREATE TABLE IF NOT EXISTS coach_memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      information TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      deleted INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      deleted_by TEXT CHECK (
        deleted_by IS NULL OR deleted_by IN ('Coach', 'user')
      )
    );

    CREATE INDEX IF NOT EXISTS idx_coach_memories_active
      ON coach_memories(deleted, expires_at);

    -- Nutrition products managed in the Fueling module (issue #26)
    CREATE TABLE IF NOT EXISTS fuel_gels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      carbs_g REAL NOT NULL CHECK (carbs_g >= 0),
      caffeine_mg REAL NOT NULL CHECK (caffeine_mg >= 0),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Gel servings and water logged against a recorded activity
    CREATE TABLE IF NOT EXISTS activity_fueling (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('gel', 'water')),
      gel_id INTEGER REFERENCES fuel_gels(id),
      quantity REAL NOT NULL CHECK (quantity > 0),
      distance_km REAL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_activity_fueling_activity_id
      ON activity_fueling(activity_id);
    CREATE INDEX IF NOT EXISTS idx_activity_fueling_gel_id
      ON activity_fueling(gel_id);
  `);

  // Older DBs created before agent_instruction still need the column
  ensurePlanStateColumn(db, "agent_instruction", "TEXT");
  // Link plan goal to an Events module row (nullable until the athlete picks one)
  ensurePlanStateColumn(db, "event_id", "INTEGER");
  ensurePlanStateColumn(db, "event_distance_km", "REAL");
  ensurePlanStateColumn(db, "event_goal_type", "TEXT");
  // Stable namespace for iCalendar UIDs across re-exports (issue #20)
  ensurePlanStateColumn(db, "calendar_uid_namespace", "TEXT");
  // Older Ask Coach threads only stored user/assistant turns
  migrateCoachMessagesTable(db);
  // Group Ask Coach turns into sessions the athlete can switch between
  migrateCoachChatSessions(db);
  // Move legacy llm_logs TEXT bodies onto disk and drop those columns
  migrateLlmLogsTable(db);

  // Seed the singleton row so UPDATEs always have a target
  const existing = db
    .prepare("SELECT id FROM plan_state WHERE id = 1")
    .get() as { id: number } | undefined;
  if (!existing) {
    db.prepare("INSERT INTO plan_state (id) VALUES (1)").run();
  }

  // Migrate legacy plan_json upcomingDays into the date-keyed table once
  seedPlanDaysFromPlanJson(db);
  // Promote freeform legacy goals into the Events table once
  seedLegacyPlanGoalAsEvent(db);
}

type PlanStateRow = {
  event_id: number | null;
  event_name: string;
  event_date: string;
  event_distance_km: number | null;
  event_goal_type: string | null;
  target_time: string;
  training_days_json: string;
  long_run_day: string | null;
  weekly_mileage_min_km: number | null;
  weekly_mileage_max_km: number | null;
  agent_instruction: string | null;
  plan_json: string | null;
  model: string | null;
  updated_at: string | null;
};

type PlanMessageRow = {
  id: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

/** Row shape for the durable per-date plan_days table */
type PlanDayRow = {
  planned_date: string;
  day_of_week: string;
  type: string;
  title: string;
  description: string;
  distance_km: number | null;
  notes: string | null;
  updated_at: string;
};

/** Parse training-day JSON from the DB into a validated weekday list */
function parseTrainingDays(raw: string): Weekday[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (day): day is Weekday => typeof day === "string" && isWeekday(day),
    );
  } catch {
    return [];
  }
}

/** Parse the structured plan JSON blob; null when empty or invalid */
function parsePlanJson(raw: string | null): StructuredTrainingPlan | null {
  if (!raw?.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as StructuredTrainingPlan;
    if (!parsed || typeof parsed !== "object") return null;
    if (!Array.isArray(parsed.phases) || !Array.isArray(parsed.upcomingDays)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Map a plan_days row into the shared PlanDayWorkout type */
function mapPlanDayRow(row: PlanDayRow): PlanDayWorkout {
  return {
    date: row.planned_date,
    dayOfWeek: row.day_of_week,
    type: row.type,
    title: row.title,
    description: row.description,
    distanceKm: row.distance_km,
    notes: row.notes,
  };
}

/**
 * Upsert prescriptions by planned_date only — never DELETE other dates.
 * Used by migrate backfill and by saveStructuredPlan.
 */
function upsertPlanDaysWithDb(
  db: Database.Database,
  days: PlanDayWorkout[],
  updatedAt = new Date().toISOString(),
): void {
  const statement = db.prepare(
    `INSERT INTO plan_days (
       planned_date, day_of_week, type, title, description,
       distance_km, notes, updated_at
     ) VALUES (
       @plannedDate, @dayOfWeek, @type, @title, @description,
       @distanceKm, @notes, @updatedAt
     )
     ON CONFLICT(planned_date) DO UPDATE SET
       day_of_week = excluded.day_of_week,
       type = excluded.type,
       title = excluded.title,
       description = excluded.description,
       distance_km = excluded.distance_km,
       notes = excluded.notes,
       updated_at = excluded.updated_at`,
  );

  const upsertMany = db.transaction((entries: PlanDayWorkout[]) => {
    for (const day of entries) {
      const plannedDate = day.date?.trim();
      // Skip malformed rows so a bad entry does not abort the whole window
      if (!plannedDate || !/^\d{4}-\d{2}-\d{2}$/.test(plannedDate)) continue;
      statement.run({
        plannedDate,
        dayOfWeek: day.dayOfWeek?.trim() || "",
        type: day.type?.trim() || "rest",
        title: day.title?.trim() || "",
        description: day.description?.trim() || "",
        distanceKm:
          typeof day.distanceKm === "number" && Number.isFinite(day.distanceKm)
            ? day.distanceKm
            : null,
        notes: day.notes?.trim() || null,
        updatedAt,
      });
    }
  });

  upsertMany(days);
}

/**
 * Load prescriptions in an inclusive YYYY-MM-DD range, oldest first.
 * Supports historical analysis outside the rolling 7-day UI window.
 */
export function listPlanDays(from: string, to: string): PlanDayWorkout[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT planned_date, day_of_week, type, title, description,
              distance_km, notes, updated_at
       FROM plan_days
       WHERE planned_date >= @from AND planned_date <= @to
       ORDER BY planned_date ASC`,
    )
    .all({ from: from.trim(), to: to.trim() }) as PlanDayRow[];

  return rows.map(mapPlanDayRow);
}

/** Load a single day's prescription, or null when none was ever saved */
export function getPlanDay(plannedDate: string): PlanDayWorkout | null {
  const db = getPlanDb();
  const row = db
    .prepare(
      `SELECT planned_date, day_of_week, type, title, description,
              distance_km, notes, updated_at
       FROM plan_days
       WHERE planned_date = @plannedDate`,
    )
    .get({ plannedDate: plannedDate.trim() }) as PlanDayRow | undefined;

  return row ? mapPlanDayRow(row) : null;
}

/** Upcoming window: today through today + 6 (local calendar) */
function listUpcomingPlanDays(): PlanDayWorkout[] {
  const today = localIsoDate();
  return listPlanDays(today, shiftIsoDate(today, UPCOMING_DAYS_WINDOW - 1));
}

/**
 * Rebuild the in-memory structured plan using durable plan_days for
 * upcomingDays so the rolling window always reflects date-keyed storage.
 */
function hydrateStructuredPlan(
  planFromJson: StructuredTrainingPlan | null,
): StructuredTrainingPlan | null {
  if (!planFromJson) return null;
  return {
    summary: planFromJson.summary,
    phases: planFromJson.phases,
    upcomingDays: listUpcomingPlanDays(),
  };
}

/** Map plan_state goal columns into the shared PlanGoal type */
function mapPlanGoal(row: PlanStateRow): PlanGoal {
  const goalType =
    row.event_goal_type === "time" || row.event_goal_type === "finish"
      ? row.event_goal_type
      : null;
  return {
    eventId: row.event_id ?? null,
    eventName: row.event_name ?? "",
    eventDate: row.event_date ?? "",
    distanceKm:
      row.event_distance_km != null && Number.isFinite(row.event_distance_km)
        ? row.event_distance_km
        : null,
    goalType,
    targetTime: row.target_time ?? "",
  };
}

/** Load the singleton plan document (goal, prefs, plan, chat) */
export function readSavedTrainingPlan(): SavedTrainingPlan {
  const db = getPlanDb();
  const row = db
    .prepare(
      `SELECT event_id, event_name, event_date, event_distance_km,
              event_goal_type, target_time, training_days_json,
              long_run_day, weekly_mileage_min_km, weekly_mileage_max_km,
              agent_instruction, plan_json, model, updated_at
       FROM plan_state WHERE id = 1`,
    )
    .get() as PlanStateRow | undefined;

  const messageRows = db
    .prepare(
      `SELECT id, role, content, created_at
       FROM plan_messages
       ORDER BY id ASC`,
    )
    .all() as PlanMessageRow[];

  if (!row) {
    return {
      goal: { ...EMPTY_PLAN_GOAL },
      preferences: { ...EMPTY_PLAN_PREFERENCES, trainingDays: [] },
      plan: null,
      model: null,
      updatedAt: null,
      messages: [],
    };
  }

  const longRunDay =
    row.long_run_day && isWeekday(row.long_run_day) ? row.long_run_day : null;

  return {
    goal: mapPlanGoal(row),
    preferences: {
      trainingDays: parseTrainingDays(row.training_days_json),
      longRunDay,
      weeklyMileageMinKm: row.weekly_mileage_min_km,
      weeklyMileageMaxKm: row.weekly_mileage_max_km,
      // Blank / missing DB value falls back to the built-in default
      agentInstruction: resolveAgentInstruction(row.agent_instruction),
    },
    // Prefer date-keyed plan_days for the rolling window; keep phases/summary in plan_json
    plan: hydrateStructuredPlan(parsePlanJson(row.plan_json)),
    model: row.model,
    updatedAt: row.updated_at,
    messages: messageRows.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      createdAt: message.created_at,
    })),
  };
}

/**
 * Link the training plan goal to an existing Events module race.
 * Copies name / date / distance / goal into denormalized plan_state columns.
 */
export function savePlanGoalFromEventId(eventId: number): SavedTrainingPlan {
  const db = getPlanDb();
  const event = db
    .prepare(
      `SELECT id, name, event_date, distance_km, goal_type, target_time
       FROM events WHERE id = ?`,
    )
    .get(eventId) as
    | {
        id: number;
        name: string;
        event_date: string;
        distance_km: number;
        goal_type: string;
        target_time: string | null;
      }
    | undefined;

  if (!event) {
    throw new Error("Event not found");
  }

  const goalType =
    event.goal_type === "time" || event.goal_type === "finish"
      ? event.goal_type
      : "finish";
  const targetTime =
    goalType === "time" && event.target_time?.trim()
      ? event.target_time.trim()
      : "";
  const updatedAt = new Date().toISOString();

  db.prepare(
    `UPDATE plan_state
     SET event_id = @eventId,
         event_name = @eventName,
         event_date = @eventDate,
         event_distance_km = @distanceKm,
         event_goal_type = @goalType,
         target_time = @targetTime,
         updated_at = @updatedAt
     WHERE id = 1`,
  ).run({
    eventId: event.id,
    eventName: event.name.trim(),
    eventDate: event.event_date.trim(),
    distanceKm: event.distance_km,
    goalType,
    targetTime,
    updatedAt,
  });

  return readSavedTrainingPlan();
}

/** Persist workout preferences on the singleton plan row */
export function savePlanPreferences(
  preferences: PlanPreferences,
): SavedTrainingPlan {
  const db = getPlanDb();
  const updatedAt = new Date().toISOString();
  db.prepare(
    `UPDATE plan_state
     SET training_days_json = @trainingDaysJson,
         long_run_day = @longRunDay,
         weekly_mileage_min_km = @weeklyMileageMinKm,
         weekly_mileage_max_km = @weeklyMileageMaxKm,
         agent_instruction = @agentInstruction,
         updated_at = @updatedAt
     WHERE id = 1`,
  ).run({
    trainingDaysJson: JSON.stringify(preferences.trainingDays),
    longRunDay: preferences.longRunDay,
    weeklyMileageMinKm: preferences.weeklyMileageMinKm,
    weeklyMileageMaxKm: preferences.weeklyMileageMaxKm,
    agentInstruction: resolveAgentInstruction(preferences.agentInstruction),
    updatedAt,
  });
  return readSavedTrainingPlan();
}

/**
 * Persist phases/summary in plan_json and upsert only the provided
 * upcomingDays into plan_days (keyed by date). Other dates are left intact
 * so advancing the rolling 7-day window does not erase history.
 */
export function saveStructuredPlan(
  plan: StructuredTrainingPlan,
  model: string | null,
): SavedTrainingPlan {
  const db = getPlanDb();
  const updatedAt = new Date().toISOString();

  // Atomic: update the macro plan blob and upsert the window's day rows together
  const persist = db.transaction(() => {
    db.prepare(
      `UPDATE plan_state
       SET plan_json = @planJson,
           model = @model,
           updated_at = @updatedAt
       WHERE id = 1`,
    ).run({
      planJson: JSON.stringify(plan),
      model: model?.trim() || null,
      updatedAt,
    });

    // Upsert by planned_date only — never wipe days outside this payload
    upsertPlanDaysWithDb(db, plan.upcomingDays ?? [], updatedAt);
  });

  persist();
  return readSavedTrainingPlan();
}

/** Append a chat / feedback turn and return the new row */
export function appendPlanMessage(
  role: "user" | "assistant",
  content: string,
): PlanMessage {
  const db = getPlanDb();
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO plan_messages (role, content, created_at)
       VALUES (@role, @content, @createdAt)`,
    )
    .run({
      role,
      content: content.trim(),
      createdAt,
    });

  return {
    id: Number(result.lastInsertRowid),
    role,
    content: content.trim(),
    createdAt,
  };
}

type ActivityNoteRow = {
  activity_id: number;
  note: string;
  updated_at: string;
};

/** Saved athlete note for one activity, or null when none exists */
export function getActivityNote(activityId: number): string | null {
  const db = getPlanDb();
  const row = db
    .prepare(
      `SELECT note FROM activity_notes WHERE activity_id = ?`,
    )
    .get(activityId) as Pick<ActivityNoteRow, "note"> | undefined;
  const note = row?.note?.trim();
  return note ? note : null;
}

/**
 * Batch-load athlete notes for many activities (e.g. recent-workout prompts).
 * Missing ids are omitted from the map.
 */
export function getActivityNotes(
  activityIds: number[],
): Map<number, string> {
  const result = new Map<number, string>();
  if (activityIds.length === 0) return result;

  const db = getPlanDb();
  const placeholders = activityIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT activity_id, note
       FROM activity_notes
       WHERE activity_id IN (${placeholders})`,
    )
    .all(...activityIds) as Array<Pick<ActivityNoteRow, "activity_id" | "note">>;

  for (const row of rows) {
    const note = row.note?.trim();
    if (note) result.set(row.activity_id, note);
  }
  return result;
}

/**
 * Upsert or clear an athlete note for one activity.
 * Empty / whitespace-only notes delete the row so workouts without notes stay clean.
 */
export function setActivityNote(
  activityId: number,
  note: string,
): { note: string | null; updatedAt: string | null } {
  const db = getPlanDb();
  const trimmed = note.trim();

  if (!trimmed) {
    db.prepare(`DELETE FROM activity_notes WHERE activity_id = ?`).run(
      activityId,
    );
    return { note: null, updatedAt: null };
  }

  const updatedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO activity_notes (activity_id, note, updated_at)
     VALUES (@activityId, @note, @updatedAt)
     ON CONFLICT(activity_id) DO UPDATE SET
       note = excluded.note,
       updated_at = excluded.updated_at`,
  ).run({
    activityId,
    note: trimmed,
    updatedAt,
  });

  return { note: trimmed, updatedAt };
}

type ActivityPlanLinkRow = {
  activity_id: number;
  planned_date: string;
  updated_at: string;
};

/** Inclusive YYYY-MM-DD range offered when linking a workout to a plan day */
export function workoutPlanLinkDateRange(
  today = localIsoDate(),
): { from: string; to: string } {
  return {
    from: shiftIsoDate(today, -WORKOUT_PLAN_LINK_WINDOW.daysBefore),
    to: shiftIsoDate(today, WORKOUT_PLAN_LINK_WINDOW.daysAfter),
  };
}

/** Plan days selectable for workout association (yesterday → today+3) */
export function listSelectablePlanDays(
  today = localIsoDate(),
): PlanDayWorkout[] {
  const { from, to } = workoutPlanLinkDateRange(today);
  return listPlanDays(from, to);
}

/** True when plannedDate falls inside the supported link window */
export function isSelectablePlanDate(
  plannedDate: string,
  today = localIsoDate(),
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(plannedDate.trim())) return false;
  const { from, to } = workoutPlanLinkDateRange(today);
  const value = plannedDate.trim();
  return value >= from && value <= to;
}

/** Saved planned_date for one activity, or null when unlinked */
export function getActivityPlanDate(activityId: number): string | null {
  const db = getPlanDb();
  const row = db
    .prepare(
      `SELECT planned_date FROM activity_plan_links WHERE activity_id = ?`,
    )
    .get(activityId) as Pick<ActivityPlanLinkRow, "planned_date"> | undefined;
  const plannedDate = row?.planned_date?.trim();
  return plannedDate || null;
}

/**
 * Planned dates that already have at least one linked activity.
 * Used by the Plan overview to decide whether today's workout is done.
 */
export function listCompletedPlanDates(
  from: string,
  to: string,
): string[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT DISTINCT planned_date AS plannedDate
       FROM activity_plan_links
       WHERE planned_date >= ? AND planned_date <= ?
       ORDER BY planned_date ASC`,
    )
    .all(from, to) as Array<{ plannedDate: string }>;

  return rows
    .map((row) => row.plannedDate?.trim())
    .filter((date): date is string => Boolean(date));
}

/**
 * Batch-load planned_date links for many activities (e.g. recent-workout prompts).
 * Missing ids are omitted from the map.
 */
export function getActivityPlanDates(
  activityIds: number[],
): Map<number, string> {
  const result = new Map<number, string>();
  if (activityIds.length === 0) return result;

  const db = getPlanDb();
  const placeholders = activityIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT activity_id, planned_date
       FROM activity_plan_links
       WHERE activity_id IN (${placeholders})`,
    )
    .all(...activityIds) as Array<
    Pick<ActivityPlanLinkRow, "activity_id" | "planned_date">
  >;

  for (const row of rows) {
    const plannedDate = row.planned_date?.trim();
    if (plannedDate) result.set(row.activity_id, plannedDate);
  }
  return result;
}

/**
 * Resolve the linked plan day for one activity.
 * Returns null when unlinked, or when the plan_days row was removed.
 */
export function getActivityPlan(activityId: number): PlanDayWorkout | null {
  const plannedDate = getActivityPlanDate(activityId);
  if (!plannedDate) return null;
  return getPlanDay(plannedDate);
}

/**
 * Upsert or clear the activity → plan_days association.
 * Null / empty plannedDate deletes the link ("No plan").
 */
export function setActivityPlanDate(
  activityId: number,
  plannedDate: string | null,
): { link: WorkoutPlanLink | null; updatedAt: string | null } {
  const db = getPlanDb();
  const trimmed = plannedDate?.trim() || null;

  if (!trimmed) {
    db.prepare(`DELETE FROM activity_plan_links WHERE activity_id = ?`).run(
      activityId,
    );
    return { link: null, updatedAt: null };
  }

  const updatedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO activity_plan_links (activity_id, planned_date, updated_at)
     VALUES (@activityId, @plannedDate, @updatedAt)
     ON CONFLICT(activity_id) DO UPDATE SET
       planned_date = excluded.planned_date,
       updated_at = excluded.updated_at`,
  ).run({
    activityId,
    plannedDate: trimmed,
    updatedAt,
  });

  return {
    link: { activityId, plannedDate: trimmed },
    updatedAt,
  };
}

/**
 * Stable DNS-like namespace for iCalendar UIDs, created once per plan DB.
 * Re-exports keep the same UID so calendar apps update instead of duplicating.
 */
export function getOrCreateCalendarUidNamespace(): string {
  const db = getPlanDb();
  const row = db
    .prepare("SELECT calendar_uid_namespace FROM plan_state WHERE id = 1")
    .get() as { calendar_uid_namespace: string | null } | undefined;

  const existing = row?.calendar_uid_namespace?.trim();
  if (existing) return existing;

  // Random suffix keeps multi-install calendars from colliding on race-1 / plan dates
  const namespace = `garmin-report-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}.local`;
  db.prepare(
    `UPDATE plan_state
     SET calendar_uid_namespace = @namespace
     WHERE id = 1`,
  ).run({ namespace });
  return namespace;
}
