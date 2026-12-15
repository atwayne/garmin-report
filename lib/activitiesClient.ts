import type { ActivitySummary, ActivityTotals } from "@/lib/activities";

/** Successful GET /api/activities payload shared by Workouts + Charts */
export type ActivitiesListResponse = {
  from: string;
  to: string;
  activities: ActivitySummary[];
  totals: ActivityTotals;
  error?: string;
};

type CacheEntry = {
  /** In-flight or resolved promise for this query string */
  promise: Promise<ActivitiesListResponse>;
  /** Populated once the request succeeds (used to skip loading flashes) */
  data?: ActivitiesListResponse;
};

/** Module-level cache so identical range queries share one network trip */
const activitiesCache = new Map<string, CacheEntry>();

/** Peek a completed cache entry without starting a fetch */
export function peekActivitiesCache(
  query: string,
): ActivitiesListResponse | undefined {
  return activitiesCache.get(query)?.data;
}

/**
 * Fetch activities for a query string (`from`/`to` + optional filters).
 * Concurrent and sequential callers with the same key share one request.
 */
export function fetchActivitiesCached(
  query: string,
): Promise<ActivitiesListResponse> {
  const existing = activitiesCache.get(query);
  if (existing) {
    return existing.promise;
  }

  const promise = (async () => {
    const response = await fetch(`/api/activities?${query}`);
    const data = (await response.json()) as ActivitiesListResponse;

    if (!response.ok) {
      // Drop failed entries so a later retry is not stuck on the error promise
      activitiesCache.delete(query);
      throw new Error(data.error ?? "Failed to load activities");
    }

    const entry = activitiesCache.get(query);
    if (entry) {
      entry.data = data;
    }
    return data;
  })();

  activitiesCache.set(query, { promise });
  return promise;
}

/** Build the activities query string from a date range (Charts / unfiltered) */
export function activitiesRangeQuery(from: string, to: string): string {
  return new URLSearchParams({ from, to }).toString();
}
