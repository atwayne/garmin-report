import type { ActivitySummary, ActivityTotals } from "@/lib/activities";

/** Successful GET /api/activities payload shared by Workouts + Charts */
export type ActivitiesListResponse = {
  from: string;
  to: string;
  activities: ActivitySummary[];
  totals: ActivityTotals;
  error?: string;
};

/** Build the activities query string from a date range (Charts / unfiltered) */
export function activitiesRangeQuery(from: string, to: string): string {
  return new URLSearchParams({ from, to }).toString();
}
