import {
  applyCoachMemoryUpdates,
  listActiveCoachMemories,
} from "@/lib/coachMemoryDb";
import {
  COACH_MEMORY_CREATED_AT_KEYS,
  COACH_MEMORY_DEFAULT_TTL_DAYS,
  COACH_MEMORY_EXPIRES_AT_KEYS,
  COACH_MEMORY_ID_KEYS,
  COACH_MEMORY_INFORMATION_KEYS,
  type CoachMemory,
  type CoachMemoryDraft,
  type CoachMemoryUpdates,
} from "@/lib/coachMemoryTypes";
import { localIsoDate, shiftIsoDate } from "@/lib/planRefreshContext";

/** Optional flags that change which memories the model may create or use */
export type CoachMemoryInstructionOptions = {
  /**
   * True when the request analyses one recorded activity.
   * Single sessions stay out of memory unless they show a pattern or trend.
   */
  singleActivity?: boolean;
};

/** Shared instructions so every LLM flow returns memory deltas only */
export function buildCoachMemoryInstructions(
  options?: CoachMemoryInstructionOptions,
): string {
  const lines = [
    "Training memories:",
    "- Use the active training memories in the user prompt as standing athlete context.",
    "- Additionally return JSON arrays named newMemories and outdatedMemories.",
    "- newMemories contains only newly generated memories, each with key information, creation date, and expiration date.",
    '- Each new memory object: { "information": string, "createdAt": "YYYY-MM-DD", "expiresAt": "YYYY-MM-DD" }.',
    "- outdatedMemories identifies existing memories that are no longer relevant, using their numeric ids (for example [{ \"id\": 12 }] or [12]).",
    "- Do not return the full memory list; send only these changes.",
    "- Use empty arrays when there is nothing new or nothing outdated.",
    "- Create memories for durable facts, preferences, injuries, constraints, and coaching observations that should influence future requests.",
    "- Set expiration from how long the fact should remain relevant.",
    // Recent workout summaries are attached to later requests, so they should not become memories
    "- Ignore memories that only restate recent workout summaries. Do not create memories from recent workout summaries. Those recorded sessions are sent with later requests as context and do not need to be stored.",
    // Sleep and HRV snapshots are attached to later requests, so they should not become memories
    "- Ignore memories that only restate sleep or HRV readings. Do not create memories from sleep or HRV data. Those readings are sent with later requests as context and do not need to be stored.",
    "- Durable athlete-stated preferences, constraints, injuries, personal bests, and standing habits may still be stored when the athlete provides them.",
  ];

  if (options?.singleActivity) {
    lines.push(
      // One session is already available as activity context on later requests
      "- Do not record this single activity as a memory unless it reveals a pattern or trend that needs attention.",
      "- Session metrics, lap details, and one-off observations from this workout will be sent as part of later requests; do not store them as memories.",
    );
  }

  return lines.join("\n");
}

/** Compact active-memory block included in every LLM user prompt */
export function formatActiveCoachMemoriesPrompt(
  memories: CoachMemory[] = listActiveCoachMemories(),
): string {
  if (memories.length === 0) {
    return "Active training memories: none.";
  }

  const lines = memories.map((memory) =>
    [
      `- id=${memory.id}`,
      `createdAt=${memory.createdAt}`,
      `expiresAt=${memory.expiresAt}`,
      `information=${memory.information}`,
    ].join(" | "),
  );

  return ["Active training memories (unexpired, not deleted):", ...lines].join(
    "\n",
  );
}

/** Read the first present string field from a dictionary of accepted keys */
function readStringField(
  row: Record<string, unknown>,
  keys: readonly string[],
): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return "";
}

/** Normalize a date-like value to YYYY-MM-DD or an ISO timestamp */
function normalizeMemoryDate(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  return fallback;
}

/** Coerce one LLM newMemories entry into a persistable draft */
function parseMemoryDraft(value: unknown, today: string): CoachMemoryDraft | null {
  if (typeof value === "string" && value.trim()) {
    return {
      information: value.trim(),
      createdAt: today,
      expiresAt: shiftIsoDate(today, COACH_MEMORY_DEFAULT_TTL_DAYS),
    };
  }
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const information = readStringField(row, COACH_MEMORY_INFORMATION_KEYS);
  if (!information) return null;

  const createdAt = normalizeMemoryDate(
    readStringField(row, COACH_MEMORY_CREATED_AT_KEYS),
    today,
  );
  const expiresAt = normalizeMemoryDate(
    readStringField(row, COACH_MEMORY_EXPIRES_AT_KEYS),
    shiftIsoDate(today, COACH_MEMORY_DEFAULT_TTL_DAYS),
  );
  return { information, createdAt, expiresAt };
}

/** Extract a memory id from a number, numeric string, or object */
function parseOutdatedMemoryId(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  for (const key of COACH_MEMORY_ID_KEYS) {
    const field = row[key];
    if (typeof field === "number" && Number.isInteger(field) && field > 0) {
      return field;
    }
    if (typeof field === "string" && /^\d+$/.test(field.trim())) {
      return Number(field.trim());
    }
  }
  return null;
}

/** Parse newMemories / outdatedMemories from an already-decoded JSON object */
export function parseCoachMemoryUpdatesFromObject(
  value: unknown,
  today = localIsoDate(),
): CoachMemoryUpdates {
  if (!value || typeof value !== "object") {
    return { newMemories: [], outdatedMemoryIds: [] };
  }
  const root = value as Record<string, unknown>;
  const newRaw = Array.isArray(root.newMemories) ? root.newMemories : [];
  const outdatedRaw = Array.isArray(root.outdatedMemories)
    ? root.outdatedMemories
    : [];

  return {
    newMemories: newRaw
      .map((entry) => parseMemoryDraft(entry, today))
      .filter((draft): draft is CoachMemoryDraft => draft != null),
    outdatedMemoryIds: outdatedRaw
      .map(parseOutdatedMemoryId)
      .filter((id): id is number => id != null),
  };
}

/** Strip optional markdown fences before JSON parsing */
function stripMarkdownFences(raw: string): string {
  let text = raw.trim();
  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }
  return text.trim();
}

/** Escape a literal for use inside a RegExp */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Unescape common JSON string sequences in a loosely extracted value */
function unescapeJsonStringContents(value: string): string {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
}

/**
 * Pull a JSON string field when the payload is nearly-JSON but contains
 * unescaped quotes inside the value (common in long Markdown write-ups).
 * Looks for `"field": "…"` ending at the quote before newMemories /
 * outdatedMemories (or the final closing brace).
 */
export function extractNamedStringFieldLoose(
  raw: string,
  field: string,
): string | null {
  const text = stripMarkdownFences(raw);
  const keyPattern = new RegExp(`"${escapeRegExp(field)}"\\s*:\\s*"`);
  const keyMatch = keyPattern.exec(text);
  if (!keyMatch || keyMatch.index == null) return null;

  const after = text.slice(keyMatch.index + keyMatch[0].length);

  // Prefer the last memory-key boundary — those fields are always at the end
  const memoryEnd = /"\s*,\s*"(?:newMemories|outdatedMemories)"\s*:/g;
  let lastMemory: RegExpExecArray | null = null;
  let match: RegExpExecArray | null;
  while ((match = memoryEnd.exec(after)) != null) {
    lastMemory = match;
  }
  if (lastMemory?.index != null) {
    return unescapeJsonStringContents(after.slice(0, lastMemory.index));
  }

  // Fallback: closing quote immediately before the final object brace
  const closeMatch = /"\s*\}\s*$/.exec(after);
  if (closeMatch?.index != null) {
    return unescapeJsonStringContents(after.slice(0, closeMatch.index));
  }

  return null;
}

/**
 * Best-effort memory arrays from a broken JSON payload that still has
 * `"newMemories"` / `"outdatedMemories"` near the end.
 */
function parseMemoriesFromBrokenPayload(text: string): CoachMemoryUpdates {
  const newIdx = text.lastIndexOf('"newMemories"');
  const outdatedIdx = text.lastIndexOf('"outdatedMemories"');
  const startIdx =
    newIdx === -1
      ? outdatedIdx
      : outdatedIdx === -1
        ? newIdx
        : Math.min(newIdx, outdatedIdx);
  if (startIdx < 0) {
    return { newMemories: [], outdatedMemoryIds: [] };
  }

  const slice = `{${text.slice(startIdx)}`;
  try {
    const parsed = JSON.parse(slice) as unknown;
    return parseCoachMemoryUpdatesFromObject(parsed);
  } catch {
    return { newMemories: [], outdatedMemoryIds: [] };
  }
}

/**
 * Find the last JSON object in a mixed markdown/JSON response.
 * Used when coach analysis keeps its markdown protocol and appends memory deltas.
 */
function extractTrailingJsonObject(raw: string): {
  parsed: unknown;
  start: number;
  end: number;
} | null {
  const text = raw.trim();
  const lastBrace = text.lastIndexOf("}");
  if (lastBrace === -1) return null;

  // Walk backward to the matching opening brace for the trailing object
  let depth = 0;
  for (let index = lastBrace; index >= 0; index -= 1) {
    const char = text[index];
    if (char === "}") depth += 1;
    if (char === "{") {
      depth -= 1;
      if (depth === 0) {
        const slice = text.slice(index, lastBrace + 1);
        try {
          return {
            parsed: JSON.parse(slice) as unknown,
            start: index,
            end: lastBrace + 1,
          };
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** Result of splitting an LLM payload into protocol content + memory deltas */
export type ParsedCoachMemoryPayload = {
  updates: CoachMemoryUpdates;
  /** Remaining protocol body after memory JSON is removed when it was appended */
  remainder: string;
  /** Parsed JSON object when the whole payload was JSON */
  json: Record<string, unknown> | null;
};

/**
 * Extract memory deltas from a JSON object or from JSON appended to markdown.
 * Missing arrays are treated as empty so existing response handling stays intact.
 * Also recovers `review` / `reply` / `analysis` when the model emitted nearly-JSON
 * with unescaped quotes inside a long Markdown string field.
 */
export function parseCoachMemoryPayload(raw: string): ParsedCoachMemoryPayload {
  const text = stripMarkdownFences(raw);

  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return {
        updates: parseCoachMemoryUpdatesFromObject(parsed),
        remainder: text,
        json: parsed as Record<string, unknown>,
      };
    }
  } catch {
    // Fall through to mixed markdown + trailing JSON / loose recovery
  }

  const trailing = extractTrailingJsonObject(text);
  if (
    trailing &&
    trailing.parsed &&
    typeof trailing.parsed === "object" &&
    !Array.isArray(trailing.parsed)
  ) {
    const obj = trailing.parsed as Record<string, unknown>;
    // Only treat the object as memory deltas when the expected keys are present
    if ("newMemories" in obj || "outdatedMemories" in obj) {
      const remainder = `${text.slice(0, trailing.start)}${text.slice(trailing.end)}`
        .replace(/```(?:json)?\s*```/gi, "")
        .trim();
      return {
        updates: parseCoachMemoryUpdatesFromObject(obj),
        remainder,
        json: obj,
      };
    }
  }

  // Recover protocol string fields from invalid JSON (unescaped quotes in Markdown)
  const looseFields = ["review", "reply", "analysis"] as const;
  const recovered: Record<string, unknown> = {};
  for (const field of looseFields) {
    const value = extractNamedStringFieldLoose(text, field);
    if (value) recovered[field] = value;
  }
  if (Object.keys(recovered).length > 0) {
    const primary =
      (typeof recovered.review === "string" && recovered.review) ||
      (typeof recovered.reply === "string" && recovered.reply) ||
      (typeof recovered.analysis === "string" && recovered.analysis) ||
      "";
    return {
      updates: parseMemoriesFromBrokenPayload(text),
      remainder: primary,
      json: recovered,
    };
  }

  return {
    updates: { newMemories: [], outdatedMemoryIds: [] },
    remainder: raw.trim(),
    json: null,
  };
}

/**
 * Persist memory deltas from an LLM response.
 * Parse failures are ignored so the original request protocol still succeeds.
 */
export function persistCoachMemoryUpdatesFromResponse(raw: string): ParsedCoachMemoryPayload {
  const parsed = parseCoachMemoryPayload(raw);
  try {
    applyCoachMemoryUpdates(parsed.updates);
  } catch {
    // Memory persistence must not break plan / analysis handling
  }
  return parsed;
}
