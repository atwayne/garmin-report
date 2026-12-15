/**
 * Fueling catalog and workout-log types.
 * Gel nutrition is stored per serving; water amounts are milliliters.
 */

/** Saved gel / nutrition product the athlete can log on a workout */
export type FuelGel = {
  id: number;
  name: string;
  /** Carbohydrate grams per serving */
  carbsG: number;
  /** Caffeine milligrams per serving; zero is allowed */
  caffeineMg: number;
  createdAt: string;
  updatedAt: string;
};

/** Fields accepted when creating or updating a gel definition */
export type FuelGelInput = {
  name: string;
  carbsG: number;
  caffeineMg: number;
};

/** Empty create/edit form defaults for a gel definition */
export const EMPTY_FUEL_GEL_INPUT: FuelGelInput = {
  name: "",
  carbsG: Number.NaN,
  caffeineMg: 0,
};

/** Workout fueling kinds supported on the activity detail page */
export type FuelingKind = "gel" | "water";

/** Dictionary of fueling kinds for UI labels and persistence */
export const FUELING_KINDS: Record<
  FuelingKind,
  { id: FuelingKind; label: string }
> = {
  gel: { id: "gel", label: "Gel" },
  water: { id: "water", label: "Water" },
};

/** One gel or water log attached to a recorded activity */
export type ActivityFuelingEntry = {
  id: number;
  activityId: number;
  kind: FuelingKind;
  /** Saved gel definition when kind is "gel"; null for water */
  gelId: number | null;
  /** Current catalog name when the gel still exists */
  gelName: string | null;
  carbsG: number | null;
  caffeineMg: number | null;
  /** Servings consumed for gels; milliliters for water */
  quantity: number;
  /** Optional workout distance in kilometers when this was consumed */
  distanceKm: number | null;
  createdAt: string;
  updatedAt: string;
};

/** Fields accepted when creating or updating a workout fueling entry */
export type ActivityFuelingInput = {
  kind: FuelingKind;
  gelId: number | null;
  quantity: number;
  distanceKm: number | null;
};

/** Type guard for fueling kind values from JSON / forms */
export function isFuelingKind(value: string): value is FuelingKind {
  return value === "gel" || value === "water";
}

/** True when name / carb / caffeine fields are valid for save */
export function isFuelGelInputReady(input: FuelGelInput): boolean {
  if (input.name.trim().length === 0) return false;
  if (!Number.isFinite(input.carbsG) || input.carbsG < 0) return false;
  if (!Number.isFinite(input.caffeineMg) || input.caffeineMg < 0) return false;
  return true;
}

/** Parse optional distance: omitted / null / blank means not recorded */
function parseOptionalDistance(value: unknown): number | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return undefined;
}

/** Coerce a JSON body into an ActivityFuelingInput with safe defaults */
export function parseActivityFuelingInput(
  body: Record<string, unknown>,
): ActivityFuelingInput {
  const kindRaw = typeof body.kind === "string" ? body.kind : "";
  const kind = isFuelingKind(kindRaw) ? kindRaw : "gel";
  const gelIdRaw = body.gelId;
  const gelId =
    typeof gelIdRaw === "number" && Number.isInteger(gelIdRaw) && gelIdRaw > 0
      ? gelIdRaw
      : null;
  const distanceKm = parseOptionalDistance(body.distanceKm);

  return {
    kind,
    gelId: kind === "gel" ? gelId : null,
    quantity:
      typeof body.quantity === "number" && Number.isFinite(body.quantity)
        ? body.quantity
        : Number.NaN,
    // Invalid distance stays NaN so readiness checks fail
    distanceKm: distanceKm === undefined ? Number.NaN : distanceKm,
  };
}

/** True when kind / quantity / gel reference / optional distance are valid */
export function isActivityFuelingInputReady(
  input: ActivityFuelingInput,
): boolean {
  if (!isFuelingKind(input.kind)) return false;
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) return false;
  if (input.distanceKm != null) {
    if (!Number.isFinite(input.distanceKm) || input.distanceKm < 0) {
      return false;
    }
  }
  if (input.kind === "gel") {
    return (
      input.gelId != null &&
      Number.isInteger(input.gelId) &&
      input.gelId > 0
    );
  }
  return input.gelId == null;
}

/** Compact number for labels (drop trailing zeros) */
export function formatFuelingNumber(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 1000) / 1000;
  return String(rounded);
}

/** Catalog line: carbs g and caffeine mg per serving */
export function formatFuelGelNutrition(gel: {
  carbsG: number;
  caffeineMg: number;
}): string {
  return `${formatFuelingNumber(gel.carbsG)} g carbs / serving · ${formatFuelingNumber(gel.caffeineMg)} mg caffeine / serving`;
}

/** One-line summary of a logged gel or water intake */
export function formatFuelingEntrySummary(entry: ActivityFuelingEntry): string {
  const distance =
    entry.distanceKm != null
      ? ` at ${formatFuelingNumber(entry.distanceKm)} km`
      : "";

  if (entry.kind === "water") {
    return `${formatFuelingNumber(entry.quantity)} ml water${distance}`;
  }

  const name = entry.gelName?.trim() || "Gel";
  const servings = formatFuelingNumber(entry.quantity);
  const unit = entry.quantity === 1 ? "serving" : "servings";
  return `${servings} ${unit} ${name}${distance}`;
}

/** Collapsed workout-detail summary across all recorded entries */
export function formatActivityFuelingSummary(
  entries: ActivityFuelingEntry[],
): string {
  if (entries.length === 0) return "No fueling recorded.";
  return entries.map(formatFuelingEntrySummary).join(" · ");
}

/**
 * Human-readable fueling block for coach analysis prompts.
 * Returns null when the workout has no recorded fueling.
 */
export function formatActivityFuelingPrompt(
  entries: ActivityFuelingEntry[],
): string | null {
  if (entries.length === 0) return null;

  const lines = entries.map((entry, index) => {
    const distance =
      entry.distanceKm != null
        ? `${formatFuelingNumber(entry.distanceKm)} km`
        : "not recorded";

    if (entry.kind === "water") {
      return [
        `Entry ${index + 1}`,
        "kind=water",
        `amount=${formatFuelingNumber(entry.quantity)} ml`,
        `distance=${distance}`,
      ].join(" | ");
    }

    const carbs =
      entry.carbsG != null
        ? `${formatFuelingNumber(entry.carbsG * entry.quantity)} g`
        : "unknown";
    const caffeine =
      entry.caffeineMg != null
        ? `${formatFuelingNumber(entry.caffeineMg * entry.quantity)} mg`
        : "unknown";

    return [
      `Entry ${index + 1}`,
      "kind=gel",
      `name=${entry.gelName?.trim() || "Gel"}`,
      `quantity=${formatFuelingNumber(entry.quantity)} serving(s)`,
      `carbs=${carbs}`,
      `caffeine=${caffeine}`,
      `distance=${distance}`,
    ].join(" | ");
  });

  return ["Workout fueling:", ...lines].join("\n");
}
