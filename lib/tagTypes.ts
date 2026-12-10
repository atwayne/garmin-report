/**
 * Shared workout-tag constants and helpers.
 * Display names stay human-readable; uniqueness is case-insensitive.
 */

/** Built-in tags offered as one-click chips on the detail page */
export const COMMON_WORKOUT_TAGS = [
  "With Kids",
  "DNF",
  "Warm up",
  "Race",
] as const;

export type CommonWorkoutTag = (typeof COMMON_WORKOUT_TAGS)[number];

/** Tag row returned by APIs / filter drawers */
export type WorkoutTag = {
  id: number;
  name: string;
};

/** Lowercase trimmed form used for case-insensitive uniqueness */
export function normalizeTagName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Deduplicate tag names case-insensitively while keeping first-seen casing.
 * Empty / whitespace-only names are dropped.
 */
export function dedupeTagNames(names: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of names) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeTagName(trimmed);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}
