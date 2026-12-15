/** Weekly vs monthly coaching review window */
export type CoachReviewPeriodKind = "week" | "month";

/** Current period vs the immediately previous one */
export type CoachReviewPeriodOffset = "current" | "previous";

/** Quick-action presets exposed by the Coach Tell UI */
export type CoachReviewPreset =
  | "week-current"
  | "week-previous"
  | "month-current"
  | "month-previous";

/** Inclusive calendar window for one period review */
export type CoachReviewPeriod = {
  kind: CoachReviewPeriodKind;
  offset: CoachReviewPeriodOffset;
  /** Period start (Monday or 1st of month) */
  from: string;
  /** Inclusive end (Sunday / month end, or today when the period is still open) */
  to: string;
  /** Canonical full-period end before clamping to today */
  periodEnd: string;
  /** Human label such as "This week" or "Week of Mar 10" */
  label: string;
};

/** One saved period-review write-up on disk */
export type SavedCoachReview = {
  review: string;
  model: string | null;
  savedAt: string | null;
  kind: CoachReviewPeriodKind;
  from: string;
  to: string;
  label: string;
  path: string;
};
