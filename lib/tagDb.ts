import { getPlanDb } from "@/lib/planDb";
import {
  dedupeTagNames,
  normalizeTagName,
  type WorkoutTag,
} from "@/lib/tagTypes";

/** Row shape for the tags catalog table */
type TagRow = {
  id: number;
  name: string;
  name_normalized: string;
  created_at: string;
};

/** Map a DB row into the shared WorkoutTag type */
function mapTagRow(row: Pick<TagRow, "id" | "name">): WorkoutTag {
  return {
    id: row.id,
    name: row.name,
  };
}

/** Load every tag assigned to one activity, ordered by name */
export function getActivityTags(activityId: number): WorkoutTag[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT t.id, t.name
       FROM activity_tags at
       INNER JOIN tags t ON t.id = at.tag_id
       WHERE at.activity_id = ?
       ORDER BY t.name COLLATE NOCASE ASC, t.id ASC`,
    )
    .all(activityId) as Array<Pick<TagRow, "id" | "name">>;

  return rows.map(mapTagRow);
}

/**
 * Replace the full tag set for one activity.
 * Creates catalog rows as needed and merges case-insensitive duplicates.
 */
export function setActivityTags(
  activityId: number,
  names: string[],
): WorkoutTag[] {
  const db = getPlanDb();
  const uniqueNames = dedupeTagNames(names);
  const now = new Date().toISOString();

  // Insert new catalog rows; existing names keep their original display casing
  const insertTag = db.prepare(
    `INSERT INTO tags (name, name_normalized, created_at)
     VALUES (@name, @nameNormalized, @createdAt)
     ON CONFLICT(name_normalized) DO NOTHING`,
  );
  const findTag = db.prepare(
    `SELECT id, name FROM tags WHERE name_normalized = ?`,
  );

  const clearLinks = db.prepare(
    `DELETE FROM activity_tags WHERE activity_id = ?`,
  );
  const linkTag = db.prepare(
    `INSERT INTO activity_tags (activity_id, tag_id, created_at)
     VALUES (?, ?, ?)`,
  );

  const apply = db.transaction(() => {
    clearLinks.run(activityId);

    const result: WorkoutTag[] = [];
    for (const name of uniqueNames) {
      const nameNormalized = normalizeTagName(name);
      insertTag.run({
        name,
        nameNormalized,
        createdAt: now,
      });
      const row = findTag.get(nameNormalized) as
        | Pick<TagRow, "id" | "name">
        | undefined;
      if (!row) continue;
      linkTag.run(activityId, row.id, now);
      result.push(mapTagRow(row));
    }

    // Stable alphabetical order for the API response
    result.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
    return result;
  });

  return apply();
}

/** Distinct tags that appear on at least one workout (for filter drawers) */
export function listUsedTags(): WorkoutTag[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT DISTINCT t.id, t.name
       FROM tags t
       INNER JOIN activity_tags at ON at.tag_id = t.id
       ORDER BY t.name COLLATE NOCASE ASC, t.id ASC`,
    )
    .all() as Array<Pick<TagRow, "id" | "name">>;

  return rows.map(mapTagRow);
}

/** Every catalog tag, including unused ones */
export function listAllTags(): WorkoutTag[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT id, name
       FROM tags
       ORDER BY name COLLATE NOCASE ASC, id ASC`,
    )
    .all() as Array<Pick<TagRow, "id" | "name">>;

  return rows.map(mapTagRow);
}

/**
 * Activity ids that carry any of the given tag names (case-insensitive).
 * Empty input returns an empty array (caller should treat as no matches).
 */
export function listActivityIdsWithTagNames(tagNames: string[]): number[] {
  const normalized = dedupeTagNames(tagNames).map(normalizeTagName);
  if (normalized.length === 0) return [];

  const db = getPlanDb();
  const placeholders = normalized.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT DISTINCT at.activity_id AS activityId
       FROM activity_tags at
       INNER JOIN tags t ON t.id = at.tag_id
       WHERE t.name_normalized IN (${placeholders})
       ORDER BY at.activity_id ASC`,
    )
    .all(...normalized) as Array<{ activityId: number }>;

  return rows.map((row) => row.activityId);
}
