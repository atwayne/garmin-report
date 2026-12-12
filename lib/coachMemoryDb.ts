import { getPlanDb } from "@/lib/planDb";
import {
  isCoachMemoryDeletedBy,
  type CoachMemory,
  type CoachMemoryDeletedBy,
  type CoachMemoryDraft,
} from "@/lib/coachMemoryTypes";
import { localIsoDate } from "@/lib/planRefreshContext";

/** Row shape for the coach_memories table */
type CoachMemoryRow = {
  id: number;
  information: string;
  created_at: string;
  expires_at: string;
  deleted: number;
  deleted_at: string | null;
  deleted_by: string | null;
};

/** Map a DB row into the shared CoachMemory type */
function mapCoachMemoryRow(row: CoachMemoryRow): CoachMemory {
  const deletedBy =
    row.deleted_by && isCoachMemoryDeletedBy(row.deleted_by)
      ? row.deleted_by
      : null;
  return {
    id: row.id,
    information: row.information ?? "",
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    deleted: row.deleted === 1,
    deletedAt: row.deleted_at,
    deletedBy,
  };
}

/**
 * True when a memory's expiration is in the past.
 * Date-only values stay valid through the end of that local calendar day.
 */
export function isCoachMemoryExpired(
  expiresAt: string,
  now = new Date(),
): boolean {
  const trimmed = expiresAt.trim();
  if (!trimmed) return false;

  // Inclusive calendar-day expiry: still active on the expiration date
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed < localIsoDate(now);
  }

  const time = Date.parse(trimmed);
  if (Number.isNaN(time)) return false;
  return time < now.getTime();
}

/** Load one memory by id, including soft-deleted rows */
export function getCoachMemory(id: number): CoachMemory | null {
  const db = getPlanDb();
  const row = db
    .prepare(
      `SELECT id, information, created_at, expires_at, deleted, deleted_at, deleted_by
       FROM coach_memories WHERE id = ?`,
    )
    .get(id) as CoachMemoryRow | undefined;
  return row ? mapCoachMemoryRow(row) : null;
}

/**
 * Non-deleted memories for the Coach page (expired rows remain visible
 * so the athlete can still review and delete them).
 */
export function listCoachMemories(): CoachMemory[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT id, information, created_at, expires_at, deleted, deleted_at, deleted_by
       FROM coach_memories
       WHERE deleted = 0
       ORDER BY created_at DESC, id DESC`,
    )
    .all() as CoachMemoryRow[];
  return rows.map(mapCoachMemoryRow);
}

/**
 * Applicable memories for LLM context: unexpired and not soft-deleted.
 * All currently active memories are treated as applicable standing context.
 */
export function listActiveCoachMemories(now = new Date()): CoachMemory[] {
  return listCoachMemories().filter(
    (memory) => !isCoachMemoryExpired(memory.expiresAt, now),
  );
}

/** Insert one LLM-generated memory and return the stored row */
export function insertCoachMemory(draft: CoachMemoryDraft): CoachMemory {
  const db = getPlanDb();
  const result = db
    .prepare(
      `INSERT INTO coach_memories (information, created_at, expires_at, deleted)
       VALUES (@information, @createdAt, @expiresAt, 0)`,
    )
    .run({
      information: draft.information.trim(),
      createdAt: draft.createdAt.trim(),
      expiresAt: draft.expiresAt.trim(),
    });

  const stored = getCoachMemory(Number(result.lastInsertRowid));
  if (!stored) {
    throw new Error("Failed to persist coach memory");
  }
  return stored;
}

/**
 * Soft-delete a memory, recording the deletion timestamp and actor.
 * Already-deleted rows are left unchanged.
 */
export function softDeleteCoachMemory(
  id: number,
  deletedBy: CoachMemoryDeletedBy,
): CoachMemory | null {
  const existing = getCoachMemory(id);
  if (!existing) return null;
  if (existing.deleted) return existing;

  const db = getPlanDb();
  const deletedAt = new Date().toISOString();
  db.prepare(
    `UPDATE coach_memories
     SET deleted = 1,
         deleted_at = @deletedAt,
         deleted_by = @deletedBy
     WHERE id = @id AND deleted = 0`,
  ).run({ id, deletedAt, deletedBy });

  return getCoachMemory(id);
}

/**
 * Persist newly returned memories and soft-delete outdated ones as Coach.
 * Duplicate active content is skipped so repeated facts do not pile up.
 */
export function applyCoachMemoryUpdates(input: {
  newMemories: CoachMemoryDraft[];
  outdatedMemoryIds: number[];
}): void {
  const db = getPlanDb();
  const persist = db.transaction(() => {
    // Soft-delete memories the model marked as no longer relevant
    for (const id of input.outdatedMemoryIds) {
      if (!Number.isInteger(id) || id <= 0) continue;
      softDeleteCoachMemory(id, "Coach");
    }

    const activeContent = new Set(
      listActiveCoachMemories().map((memory) =>
        memory.information.trim().toLowerCase(),
      ),
    );

    for (const draft of input.newMemories) {
      const information = draft.information.trim();
      if (!information) continue;
      const key = information.toLowerCase();
      // Skip exact duplicates of memories that are still active
      if (activeContent.has(key)) continue;
      insertCoachMemory({
        information,
        createdAt: draft.createdAt,
        expiresAt: draft.expiresAt,
      });
      activeContent.add(key);
    }
  });

  persist();
}
