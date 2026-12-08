import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { resolveGarminDataRoot } from "@/lib/coachStorage";
import {
  EMPTY_PLAN_GOAL,
  EMPTY_PLAN_PREFERENCES,
  isWeekday,
  resolveAgentInstruction,
  type LlmLogEntry,
  type LlmLogSource,
  type PlanGoal,
  type PlanMessage,
  type PlanPreferences,
  type SavedTrainingPlan,
  type StructuredTrainingPlan,
  type Weekday,
} from "@/lib/planTypes";

// Re-export types used by callers that only import the DB module
export type {
  LlmLogEntry,
  LlmLogSource,
  PlanGoal,
  PlanMessage,
  PlanPreferences,
  SavedTrainingPlan,
  StructuredTrainingPlan,
} from "@/lib/planTypes";

/** Filename for the writable training-plan database next to garmin.db */
const PLAN_DB_FILENAME = "training_plan.db";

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

/** Create singleton plan + message tables when missing */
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

    -- Full LLM request/response audit log (plan build + coach analyse)
    CREATE TABLE IF NOT EXISTS llm_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL CHECK (source IN ('plan', 'coach')),
      model TEXT,
      request TEXT NOT NULL,
      response TEXT,
      error TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Older DBs created before agent_instruction still need the column
  ensurePlanStateColumn(db, "agent_instruction", "TEXT");

  // Seed the singleton row so UPDATEs always have a target
  const existing = db
    .prepare("SELECT id FROM plan_state WHERE id = 1")
    .get() as { id: number } | undefined;
  if (!existing) {
    db.prepare("INSERT INTO plan_state (id) VALUES (1)").run();
  }
}

type PlanStateRow = {
  event_name: string;
  event_date: string;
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

/** Load the singleton plan document (goal, prefs, plan, chat) */
export function readSavedTrainingPlan(): SavedTrainingPlan {
  const db = getPlanDb();
  const row = db
    .prepare(
      `SELECT event_name, event_date, target_time, training_days_json,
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
    goal: {
      eventName: row.event_name ?? "",
      eventDate: row.event_date ?? "",
      targetTime: row.target_time ?? "",
    },
    preferences: {
      trainingDays: parseTrainingDays(row.training_days_json),
      longRunDay,
      weeklyMileageMinKm: row.weekly_mileage_min_km,
      weeklyMileageMaxKm: row.weekly_mileage_max_km,
      // Blank / missing DB value falls back to the built-in default
      agentInstruction: resolveAgentInstruction(row.agent_instruction),
    },
    plan: parsePlanJson(row.plan_json),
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

/** Persist the race goal fields on the singleton plan row */
export function savePlanGoal(goal: PlanGoal): SavedTrainingPlan {
  const db = getPlanDb();
  const updatedAt = new Date().toISOString();
  db.prepare(
    `UPDATE plan_state
     SET event_name = @eventName,
         event_date = @eventDate,
         target_time = @targetTime,
         updated_at = @updatedAt
     WHERE id = 1`,
  ).run({
    eventName: goal.eventName.trim(),
    eventDate: goal.eventDate.trim(),
    targetTime: goal.targetTime.trim(),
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

/** Upsert the structured plan JSON + model after Build / Save */
export function saveStructuredPlan(
  plan: StructuredTrainingPlan,
  model: string | null,
): SavedTrainingPlan {
  const db = getPlanDb();
  const updatedAt = new Date().toISOString();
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

type LlmLogRow = {
  id: number;
  source: LlmLogSource;
  model: string | null;
  request: string;
  response: string | null;
  error: string | null;
  created_at: string;
};

/** Persist one LLM exchange (success or failure) for the readonly history page */
export function appendLlmLog(input: {
  source: LlmLogSource;
  model?: string | null;
  request: string;
  response?: string | null;
  error?: string | null;
}): LlmLogEntry {
  const db = getPlanDb();
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO llm_logs (source, model, request, response, error, created_at)
       VALUES (@source, @model, @request, @response, @error, @createdAt)`,
    )
    .run({
      source: input.source,
      model: input.model?.trim() || null,
      request: input.request,
      response: input.response ?? null,
      error: input.error?.trim() || null,
      createdAt,
    });

  return {
    id: Number(result.lastInsertRowid),
    source: input.source,
    model: input.model?.trim() || null,
    request: input.request,
    response: input.response ?? null,
    error: input.error?.trim() || null,
    createdAt,
  };
}

/** Newest-first LLM audit log for the history page */
export function listLlmLogs(limit = 200): LlmLogEntry[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT id, source, model, request, response, error, created_at
       FROM llm_logs
       ORDER BY id DESC
       LIMIT @limit`,
    )
    .all({ limit }) as LlmLogRow[];

  return rows.map((row) => ({
    id: row.id,
    source: row.source,
    model: row.model,
    request: row.request,
    response: row.response,
    error: row.error,
    createdAt: row.created_at,
  }));
}
