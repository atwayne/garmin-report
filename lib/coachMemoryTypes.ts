/** Who marked a training memory as deleted */
export type CoachMemoryDeletedBy = "Coach" | "user";

/** Persisted LLM-generated training memory shown on the Coach page */
export type CoachMemory = {
  id: number;
  /** Key information the coach should remember */
  information: string;
  /** Creation timestamp (ISO) or calendar date */
  createdAt: string;
  /** Expiration timestamp (ISO) or calendar date */
  expiresAt: string;
  /** Soft-delete flag; deleted rows stay in SQLite */
  deleted: boolean;
  deletedAt: string | null;
  deletedBy: CoachMemoryDeletedBy | null;
};

/** Newly generated memory payload returned by the LLM */
export type CoachMemoryDraft = {
  information: string;
  createdAt: string;
  expiresAt: string;
};

/** Memory deltas the LLM is asked to return alongside existing protocols */
export type CoachMemoryUpdates = {
  newMemories: CoachMemoryDraft[];
  outdatedMemoryIds: number[];
};

/** Dictionary of accepted LLM field names for a memory's key information */
export const COACH_MEMORY_INFORMATION_KEYS = [
  "information",
  "content",
  "text",
  "memory",
  "keyInformation",
] as const;

/** Dictionary of accepted LLM field names for a memory creation date */
export const COACH_MEMORY_CREATED_AT_KEYS = [
  "createdAt",
  "created_at",
  "creationDate",
  "created",
] as const;

/** Dictionary of accepted LLM field names for a memory expiration date */
export const COACH_MEMORY_EXPIRES_AT_KEYS = [
  "expiresAt",
  "expires_at",
  "expirationDate",
  "expires",
  "expiry",
] as const;

/** Dictionary of accepted LLM field names that identify an existing memory */
export const COACH_MEMORY_ID_KEYS = ["id", "memoryId", "memory_id"] as const;

/** Default lifetime when the LLM omits an expiration date */
export const COACH_MEMORY_DEFAULT_TTL_DAYS = 90;

/** Type guard for soft-delete actor values stored in SQLite */
export function isCoachMemoryDeletedBy(
  value: string,
): value is CoachMemoryDeletedBy {
  return value === "Coach" || value === "user";
}
