import { getPlanDb } from "@/lib/planDb";
import {
  isActivityFuelingInputReady,
  isFuelGelInputReady,
  isFuelingKind,
  type ActivityFuelingEntry,
  type ActivityFuelingInput,
  type FuelGel,
  type FuelGelInput,
  type FuelingKind,
} from "@/lib/fuelingTypes";

/** Row shape for the fuel_gels catalog table */
type FuelGelRow = {
  id: number;
  name: string;
  carbs_g: number;
  caffeine_mg: number;
  created_at: string;
  updated_at: string;
};

/** Row shape for activity_fueling, joined with the current gel catalog */
type ActivityFuelingRow = {
  id: number;
  activity_id: number;
  kind: string;
  gel_id: number | null;
  quantity: number;
  distance_km: number | null;
  created_at: string;
  updated_at: string;
  gel_name: string | null;
  carbs_g: number | null;
  caffeine_mg: number | null;
};

/** Map a catalog row into the shared FuelGel type */
function mapFuelGelRow(row: FuelGelRow): FuelGel {
  return {
    id: row.id,
    name: row.name,
    carbsG: row.carbs_g,
    caffeineMg: row.caffeine_mg,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Map a joined fueling row into the shared ActivityFuelingEntry type */
function mapActivityFuelingRow(row: ActivityFuelingRow): ActivityFuelingEntry {
  const kind: FuelingKind = isFuelingKind(row.kind) ? row.kind : "gel";
  return {
    id: row.id,
    activityId: row.activity_id,
    kind,
    gelId: row.gel_id,
    gelName: row.gel_name,
    carbsG: row.carbs_g,
    caffeineMg: row.caffeine_mg,
    quantity: row.quantity,
    distanceKm: row.distance_km,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Normalize gel create/update payload before writing */
function normalizeGelInput(input: FuelGelInput): FuelGelInput {
  return {
    name: input.name.trim(),
    carbsG: input.carbsG,
    caffeineMg: input.caffeineMg,
  };
}

/** Normalize a workout fueling payload before writing */
function normalizeFuelingInput(
  input: ActivityFuelingInput,
): ActivityFuelingInput {
  const kind = input.kind;
  return {
    kind,
    gelId: kind === "gel" ? input.gelId : null,
    quantity: input.quantity,
    distanceKm:
      input.distanceKm != null && Number.isFinite(input.distanceKm)
        ? input.distanceKm
        : null,
  };
}

/** Load every saved gel definition, alphabetical by name */
export function listFuelGels(): FuelGel[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `SELECT id, name, carbs_g, caffeine_mg, created_at, updated_at
       FROM fuel_gels
       ORDER BY name COLLATE NOCASE ASC, id ASC`,
    )
    .all() as FuelGelRow[];

  return rows.map(mapFuelGelRow);
}

/** Load one gel definition by id, or null when missing */
export function getFuelGel(gelId: number): FuelGel | null {
  const db = getPlanDb();
  const row = db
    .prepare(
      `SELECT id, name, carbs_g, caffeine_mg, created_at, updated_at
       FROM fuel_gels
       WHERE id = ?`,
    )
    .get(gelId) as FuelGelRow | undefined;

  return row ? mapFuelGelRow(row) : null;
}

/** Insert a new gel definition and return the persisted row */
export function createFuelGel(input: FuelGelInput): FuelGel {
  const normalized = normalizeGelInput(input);
  if (!isFuelGelInputReady(normalized)) {
    throw new Error(
      "Gel needs a name, carbohydrate grams per serving, and caffeine milligrams per serving",
    );
  }

  const db = getPlanDb();
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO fuel_gels (name, carbs_g, caffeine_mg, created_at, updated_at)
       VALUES (@name, @carbsG, @caffeineMg, @createdAt, @updatedAt)`,
    )
    .run({
      name: normalized.name,
      carbsG: normalized.carbsG,
      caffeineMg: normalized.caffeineMg,
      createdAt: now,
      updatedAt: now,
    });

  const created = getFuelGel(Number(result.lastInsertRowid));
  if (!created) throw new Error("Failed to load created gel");
  return created;
}

/** Update an existing gel definition */
export function updateFuelGel(gelId: number, input: FuelGelInput): FuelGel {
  const existing = getFuelGel(gelId);
  if (!existing) {
    throw new Error("Gel not found");
  }

  const normalized = normalizeGelInput(input);
  if (!isFuelGelInputReady(normalized)) {
    throw new Error(
      "Gel needs a name, carbohydrate grams per serving, and caffeine milligrams per serving",
    );
  }

  const db = getPlanDb();
  const updatedAt = new Date().toISOString();
  db.prepare(
    `UPDATE fuel_gels
     SET name = @name,
         carbs_g = @carbsG,
         caffeine_mg = @caffeineMg,
         updated_at = @updatedAt
     WHERE id = @id`,
  ).run({
    id: gelId,
    name: normalized.name,
    carbsG: normalized.carbsG,
    caffeineMg: normalized.caffeineMg,
    updatedAt,
  });

  const updated = getFuelGel(gelId);
  if (!updated) throw new Error("Failed to load updated gel");
  return updated;
}

/**
 * Delete a gel definition.
 * Blocked while any workout still logs that product so history stays intact.
 */
export function deleteFuelGel(gelId: number): void {
  const existing = getFuelGel(gelId);
  if (!existing) {
    throw new Error("Gel not found");
  }

  const db = getPlanDb();
  const used = db
    .prepare(
      `SELECT COUNT(*) AS count FROM activity_fueling WHERE gel_id = ?`,
    )
    .get(gelId) as { count: number };
  if (used.count > 0) {
    throw new Error(
      "This gel is logged on a workout — remove those fueling entries first",
    );
  }

  db.prepare("DELETE FROM fuel_gels WHERE id = ?").run(gelId);
}

const ACTIVITY_FUELING_SELECT = `
  SELECT
    f.id,
    f.activity_id,
    f.kind,
    f.gel_id,
    f.quantity,
    f.distance_km,
    f.created_at,
    f.updated_at,
    g.name AS gel_name,
    g.carbs_g,
    g.caffeine_mg
  FROM activity_fueling f
  LEFT JOIN fuel_gels g ON g.id = f.gel_id
`;

/** Load fueling entries for one activity, earliest distance first */
export function listActivityFueling(
  activityId: number,
): ActivityFuelingEntry[] {
  const db = getPlanDb();
  const rows = db
    .prepare(
      `${ACTIVITY_FUELING_SELECT}
       WHERE f.activity_id = ?
       ORDER BY
         CASE WHEN f.distance_km IS NULL THEN 1 ELSE 0 END ASC,
         f.distance_km ASC,
         f.id ASC`,
    )
    .all(activityId) as ActivityFuelingRow[];

  return rows.map(mapActivityFuelingRow);
}

/** Load one fueling entry that belongs to the given activity */
export function getActivityFuelingEntry(
  activityId: number,
  entryId: number,
): ActivityFuelingEntry | null {
  const db = getPlanDb();
  const row = db
    .prepare(
      `${ACTIVITY_FUELING_SELECT}
       WHERE f.activity_id = ? AND f.id = ?`,
    )
    .get(activityId, entryId) as ActivityFuelingRow | undefined;

  return row ? mapActivityFuelingRow(row) : null;
}

/** Insert a gel or water log for one activity */
export function createActivityFueling(
  activityId: number,
  input: ActivityFuelingInput,
): ActivityFuelingEntry {
  const normalized = normalizeFuelingInput(input);
  if (!isActivityFuelingInputReady(normalized)) {
    throw new Error(
      "Fueling needs a gel and servings, or a water amount, plus an optional distance",
    );
  }

  if (normalized.kind === "gel") {
    const gel = getFuelGel(normalized.gelId!);
    if (!gel) throw new Error("Gel not found");
  }

  const db = getPlanDb();
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO activity_fueling (
         activity_id, kind, gel_id, quantity, distance_km, created_at, updated_at
       ) VALUES (
         @activityId, @kind, @gelId, @quantity, @distanceKm, @createdAt, @updatedAt
       )`,
    )
    .run({
      activityId,
      kind: normalized.kind,
      gelId: normalized.gelId,
      quantity: normalized.quantity,
      distanceKm: normalized.distanceKm,
      createdAt: now,
      updatedAt: now,
    });

  const created = getActivityFuelingEntry(
    activityId,
    Number(result.lastInsertRowid),
  );
  if (!created) throw new Error("Failed to load created fueling entry");
  return created;
}

/** Update a gel or water log that belongs to one activity */
export function updateActivityFueling(
  activityId: number,
  entryId: number,
  input: ActivityFuelingInput,
): ActivityFuelingEntry {
  const existing = getActivityFuelingEntry(activityId, entryId);
  if (!existing) {
    throw new Error("Fueling entry not found");
  }

  const normalized = normalizeFuelingInput(input);
  if (!isActivityFuelingInputReady(normalized)) {
    throw new Error(
      "Fueling needs a gel and servings, or a water amount, plus an optional distance",
    );
  }

  if (normalized.kind === "gel") {
    const gel = getFuelGel(normalized.gelId!);
    if (!gel) throw new Error("Gel not found");
  }

  const db = getPlanDb();
  const updatedAt = new Date().toISOString();
  db.prepare(
    `UPDATE activity_fueling
     SET kind = @kind,
         gel_id = @gelId,
         quantity = @quantity,
         distance_km = @distanceKm,
         updated_at = @updatedAt
     WHERE id = @id AND activity_id = @activityId`,
  ).run({
    id: entryId,
    activityId,
    kind: normalized.kind,
    gelId: normalized.gelId,
    quantity: normalized.quantity,
    distanceKm: normalized.distanceKm,
    updatedAt,
  });

  const updated = getActivityFuelingEntry(activityId, entryId);
  if (!updated) throw new Error("Failed to load updated fueling entry");
  return updated;
}

/** Remove one fueling log from a workout */
export function deleteActivityFueling(
  activityId: number,
  entryId: number,
): void {
  const existing = getActivityFuelingEntry(activityId, entryId);
  if (!existing) {
    throw new Error("Fueling entry not found");
  }

  const db = getPlanDb();
  db.prepare(
    `DELETE FROM activity_fueling WHERE id = ? AND activity_id = ?`,
  ).run(entryId, activityId);
}
