import type { CoachReviewPeriod } from "@/lib/coachReviewTypes";
import type { CoachMemory } from "@/lib/coachMemoryTypes";

/** Memory row returned by the Coach APIs */
export type CoachMemoryView = CoachMemory & { expired?: boolean };

/** Unsaved / saved period-review reply shown on the Period Reviews leaf */
export type ReviewReplyState = {
  review: string;
  model: string | null;
  period: CoachReviewPeriod;
  empty: boolean;
  savedAt: string | null;
  saveError?: string;
};

/** One saved period review listed for later revisit */
export type SavedReviewSummary = {
  review: string;
  model: string | null;
  savedAt: string | null;
  kind: "week" | "month";
  from: string;
  to: string;
  label: string;
};
