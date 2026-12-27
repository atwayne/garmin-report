import { memoryCountsFromLog } from "@/lib/llmLogMemoryCounts";
import {
  assembleIncrementalLlmRequest,
  readLlmLogBody,
  relativeLlmLogBodyPath,
  utf8ByteLength,
  writeLlmLogBody,
} from "@/lib/llmLogStorage";
import { getPlanDb } from "@/lib/planDb";
import type {
  LlmLogEntry,
  LlmLogSource,
  LlmLogSummary,
} from "@/lib/planTypes";

/** Newest audit rows returned to the LLM History list */
const LLM_LOG_LIST_LIMIT = 200;

/** Safety cap when walking a tool-loop chain of incremental request bodies */
const LLM_LOG_CHAIN_LIMIT = 32;

/** Row shape for the metadata-only llm_logs table */
type LlmLogRow = {
  id: number;
  source: LlmLogSource;
  model: string | null;
  created_at: string;
  body_path: string | null;
  request_bytes: number;
  response_bytes: number;
  error: string | null;
  new_memory_count: number;
  deleted_memory_count: number;
  request_prev_id: number | null;
};

/** Map a DB row into the history-list summary (no prompt/response bodies) */
function mapLlmLogSummary(row: LlmLogRow): LlmLogSummary {
  return {
    id: row.id,
    source: row.source,
    model: row.model,
    createdAt: row.created_at,
    bodyPath: row.body_path,
    requestBytes: row.request_bytes ?? 0,
    responseBytes: row.response_bytes ?? 0,
    error: row.error,
    newMemoryCount: row.new_memory_count ?? 0,
    deletedMemoryCount: row.deleted_memory_count ?? 0,
  };
}

const LLM_LOG_SELECT = `id, source, model, created_at, body_path, request_bytes,
  response_bytes, error, new_memory_count, deleted_memory_count, request_prev_id`;

/** Load one metadata row, or null when the id is unknown */
function getLlmLogRow(id: number): LlmLogRow | null {
  const db = getPlanDb();
  const row = db
    .prepare(`SELECT ${LLM_LOG_SELECT} FROM llm_logs WHERE id = ?`)
    .get(id) as LlmLogRow | undefined;
  return row ?? null;
}

/**
 * Persist one LLM exchange (success or failure) for the readonly history page.
 * Metadata stays in SQLite; the request/response body is gzipped on disk.
 */
export function appendLlmLog(input: {
  source: LlmLogSource;
  model?: string | null;
  request: string;
  response?: string | null;
  error?: string | null;
  /** Previous log in this tool-loop turn; later rounds store only the delta */
  requestPrevId?: number | null;
  /** True when `request` is the newly appended messages rather than the full prompt */
  incremental?: boolean;
}): LlmLogSummary {
  const db = getPlanDb();
  const createdAt = new Date().toISOString();
  const request = input.request;
  const response = input.response ?? null;
  const error = input.error?.trim() || null;
  const counts = memoryCountsFromLog(response);
  const incremental = Boolean(input.incremental && input.requestPrevId);

  const result = db
    .prepare(
      `INSERT INTO llm_logs (
         source, model, created_at, body_path, request_bytes, response_bytes,
         error, new_memory_count, deleted_memory_count, request_prev_id
       ) VALUES (
         @source, @model, @createdAt, NULL, @requestBytes, @responseBytes,
         @error, @newMemoryCount, @deletedMemoryCount, @requestPrevId
       )`,
    )
    .run({
      source: input.source,
      model: input.model?.trim() || null,
      createdAt,
      requestBytes: utf8ByteLength(request),
      responseBytes: utf8ByteLength(response),
      error,
      newMemoryCount: counts.newMemoryCount,
      deletedMemoryCount: counts.deletedMemoryCount,
      requestPrevId: incremental ? input.requestPrevId : null,
    });

  const id = Number(result.lastInsertRowid);
  const bodyPath = relativeLlmLogBodyPath(createdAt, id);

  try {
    writeLlmLogBody(bodyPath, {
      request,
      response,
      incremental,
    });
  } catch (writeError) {
    // Do not leave a metadata row that points at a missing body
    db.prepare(`DELETE FROM llm_logs WHERE id = ?`).run(id);
    throw writeError;
  }

  db.prepare(`UPDATE llm_logs SET body_path = @bodyPath WHERE id = @id`).run({
    bodyPath,
    id,
  });

  return {
    id,
    source: input.source,
    model: input.model?.trim() || null,
    createdAt,
    bodyPath,
    requestBytes: utf8ByteLength(request),
    responseBytes: utf8ByteLength(response),
    error,
    newMemoryCount: counts.newMemoryCount,
    deletedMemoryCount: counts.deletedMemoryCount,
  };
}

/** Newest-first LLM audit metadata for the history list (bodies stay on disk) */
export function listLlmLogs(limit = LLM_LOG_LIST_LIMIT): LlmLogSummary[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT ${LLM_LOG_SELECT}
       FROM llm_logs
       ORDER BY id DESC
       LIMIT @limit`,
    )
    .all({ limit }) as LlmLogRow[];

  return rows.map(mapLlmLogSummary);
}

/**
 * Walk request_prev_id from this row back to the turn's first log.
 * Returns oldest-first so incremental bodies can be concatenated.
 */
function loadRequestChain(row: LlmLogRow): LlmLogRow[] {
  const chain: LlmLogRow[] = [row];
  let current = row;
  while (
    current.request_prev_id != null &&
    chain.length < LLM_LOG_CHAIN_LIMIT
  ) {
    const previous = getLlmLogRow(current.request_prev_id);
    if (!previous) break;
    chain.push(previous);
    current = previous;
  }
  return chain.reverse();
}

/**
 * Load one audit entry with assembled request/response bodies.
 * Incremental tool-loop rounds are expanded into the full prompt the model saw.
 */
export function getLlmLog(id: number): LlmLogEntry | null {
  const row = getLlmLogRow(id);
  if (!row) return null;

  const summary = mapLlmLogSummary(row);
  if (!row.body_path) {
    return { ...summary, request: "", response: null };
  }

  const chain = loadRequestChain(row);
  const requestParts: string[] = [];
  let response: string | null = null;

  for (const step of chain) {
    if (!step.body_path) continue;
    const body = readLlmLogBody(step.body_path);
    requestParts.push(body.request);
    if (step.id === row.id) {
      response = body.response;
    }
  }

  const request =
    chain.length > 1
      ? assembleIncrementalLlmRequest(requestParts)
      : (requestParts[0] ?? "");

  return {
    ...summary,
    request,
    response,
  };
}
