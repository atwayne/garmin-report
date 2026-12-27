import type Database from "better-sqlite3";
import { memoryCountsFromLog } from "@/lib/llmLogMemoryCounts";
import {
  relativeLlmLogBodyPath,
  utf8ByteLength,
  writeLlmLogBody,
} from "@/lib/llmLogStorage";

/** Column names currently on llm_logs */
function llmLogColumnNames(db: Database.Database): Set<string> {
  const columns = db.prepare("PRAGMA table_info(llm_logs)").all() as Array<{
    name: string;
  }>;
  return new Set(columns.map((column) => column.name));
}

/** Add a column when an older llm_logs table is missing it */
function ensureLlmLogColumn(
  db: Database.Database,
  column: string,
  definition: string,
): void {
  if (llmLogColumnNames(db).has(column)) return;
  db.exec(`ALTER TABLE llm_logs ADD COLUMN ${column} ${definition}`);
}

/** Keep AUTOINCREMENT from reusing ids after the table is rebuilt */
function restoreLlmLogSequence(db: Database.Database, maxId: number): void {
  if (maxId <= 0) return;
  const row = db
    .prepare(`SELECT seq FROM sqlite_sequence WHERE name = 'llm_logs'`)
    .get() as { seq: number } | undefined;
  if (row) {
    if (row.seq < maxId) {
      db.prepare(
        `UPDATE sqlite_sequence SET seq = @maxId WHERE name = 'llm_logs'`,
      ).run({ maxId });
    }
    return;
  }
  db.prepare(
    `INSERT INTO sqlite_sequence (name, seq) VALUES ('llm_logs', @maxId)`,
  ).run({ maxId });
}

type LegacyLlmLogRow = {
  id: number;
  request: string;
  response: string | null;
  created_at: string;
};

/**
 * Move leftover TEXT bodies onto disk and drop the request/response columns.
 * Safe to run on every startup: already-migrated DBs are a no-op.
 */
export function migrateLlmLogsTable(db: Database.Database): void {
  const table = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'llm_logs'`,
    )
    .get() as { name: string } | undefined;
  if (!table) return;

  const columns = llmLogColumnNames(db);
  // Fresh installs already create the metadata-only schema
  if (!columns.has("request")) return;

  // Stage metadata columns on the legacy table before rewriting it
  ensureLlmLogColumn(db, "body_path", "TEXT");
  ensureLlmLogColumn(db, "request_bytes", "INTEGER NOT NULL DEFAULT 0");
  ensureLlmLogColumn(db, "response_bytes", "INTEGER NOT NULL DEFAULT 0");
  ensureLlmLogColumn(db, "new_memory_count", "INTEGER NOT NULL DEFAULT 0");
  ensureLlmLogColumn(db, "deleted_memory_count", "INTEGER NOT NULL DEFAULT 0");
  ensureLlmLogColumn(db, "request_prev_id", "INTEGER");

  const pending = db
    .prepare(
      `SELECT id, request, response, created_at
       FROM llm_logs
       WHERE body_path IS NULL OR body_path = ''
       ORDER BY id ASC`,
    )
    .all() as LegacyLlmLogRow[];

  const updateBody = db.prepare(
    `UPDATE llm_logs
     SET body_path = @bodyPath,
         request_bytes = @requestBytes,
         response_bytes = @responseBytes,
         new_memory_count = @newMemoryCount,
         deleted_memory_count = @deletedMemoryCount
     WHERE id = @id`,
  );

  // Write each legacy blob before any column drop so a crash can resume
  for (const row of pending) {
    const bodyPath = relativeLlmLogBodyPath(row.created_at, row.id);
    writeLlmLogBody(bodyPath, {
      request: row.request ?? "",
      response: row.response,
      incremental: false,
    });
    const counts = memoryCountsFromLog(row.response);
    updateBody.run({
      id: row.id,
      bodyPath,
      requestBytes: utf8ByteLength(row.request),
      responseBytes: utf8ByteLength(row.response),
      newMemoryCount: counts.newMemoryCount,
      deletedMemoryCount: counts.deletedMemoryCount,
    });
  }

  const remaining = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM llm_logs
       WHERE body_path IS NULL OR body_path = ''`,
    )
    .get() as { count: number };
  if (remaining.count > 0) {
    throw new Error("LLM log migration left rows without a body path");
  }

  const maxIdRow = db
    .prepare(`SELECT COALESCE(MAX(id), 0) AS maxId FROM llm_logs`)
    .get() as { maxId: number };

  // Rebuild without the unbounded TEXT columns so training_plan.db can shrink
  const rebuild = db.transaction(() => {
    db.exec(`
      CREATE TABLE llm_logs_migrated (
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
      INSERT INTO llm_logs_migrated (
        id, source, model, created_at, body_path, request_bytes, response_bytes,
        error, new_memory_count, deleted_memory_count, request_prev_id
      )
      SELECT
        id, source, model, created_at, body_path,
        COALESCE(request_bytes, 0), COALESCE(response_bytes, 0),
        error, COALESCE(new_memory_count, 0), COALESCE(deleted_memory_count, 0),
        request_prev_id
      FROM llm_logs;
      DROP TABLE llm_logs;
      ALTER TABLE llm_logs_migrated RENAME TO llm_logs;
    `);
    restoreLlmLogSequence(db, maxIdRow.maxId);
  });
  rebuild();

  // Reclaim pages previously used by prompt/response TEXT
  try {
    db.exec("VACUUM");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Could not VACUUM training_plan.db after LLM log migration: ${message}`);
  }

  if (pending.length > 0) {
    console.log(
      `Migrated ${pending.length} LLM audit bodies to files under llm-logs/`,
    );
  }
}
