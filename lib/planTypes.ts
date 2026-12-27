/** Weekdays used for training preferences (Monday–Sunday) */
export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

/** Display labels for weekday checkboxes / selects */
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

/** Race / event goal for the overall training plan (linked Events module row) */
export type PlanGoal = {
  /** Selected race event id; null when no target event is linked yet */
  eventId: number | null;
  eventName: string;
  /** ISO date YYYY-MM-DD */
  eventDate: string;
  /** Race distance in km from the linked event; null when unset */
  distanceKm: number | null;
  /**
   * "time" = chase a finish time; "finish" = complete without a time goal.
   * Null when no event is linked.
   */
  goalType: "time" | "finish" | null;
  /** Target finish time as H:MM:SS; empty when finish-only or unset */
  targetTime: string;
};

/**
 * Default coaching principles injected into the plan agent system prompt.
 * Athletes can customize this text in Workout preferences.
 */
export const DEFAULT_AGENT_INSTRUCTION = `Your primary responsibility is to maximize the effectiveness of the entire training cycle, not to make every individual week comfortable. Think in terms of cumulative training load, progressive physiological adaptation, and phase-specific objectives. Never make an isolated adjustment without evaluating its consequences for the overall training plan.

- Every quality workout must have a clearly defined physiological objective.
- Avoid introducing workouts solely for variety or because they commonly appear in marathon training plans.
- Maintain consistency in the weekly training structure wherever possible.
- Quality sessions should complement each other rather than compete for recovery resources.
- Consider the interaction between consecutive workouts, particularly the accumulated stress from threshold, VO2max, marathon-pace, and long-run sessions.
- Each phase must have distinct training objectives and appropriate workout characteristics.
- Do not reduce mileage simply because a week contains challenging workouts; evaluate total training stress before making adjustments.
- Evaluate whether the accumulated training stimulus is sufficient for the target marathon performance.`;

/** Workout-day preferences that shape the LLM prompt */
export type PlanPreferences = {
  /** Days the athlete wants to train (other days are rest) */
  trainingDays: Weekday[];
  /** Preferred long-run weekday; must be one of trainingDays when set */
  longRunDay: Weekday | null;
  /** Preferred weekly mileage lower bound in km */
  weeklyMileageMinKm: number | null;
  /** Preferred weekly mileage upper bound in km */
  weeklyMileageMaxKm: number | null;
  /** Free-form coaching principles for the plan agent (system prompt) */
  agentInstruction: string;
};

/** High-level training phase returned by the LLM */
export type PlanPhase = {
  name: string;
  startDate: string;
  endDate: string;
  focus: string;
};

/** Single day in the upcoming-week prescription */
export type PlanDayWorkout = {
  date: string;
  dayOfWeek: string;
  type: string;
  title: string;
  /** Structured workout text, e.g. 5*8min@4'00 w/3min Recovery */
  description: string;
  distanceKm: number | null;
  /** Concise workout-specific purpose from the coach LLM; null when omitted */
  notes: string | null;
};

/** Parsed structured plan payload from the LLM */
export type StructuredTrainingPlan = {
  summary: string;
  phases: PlanPhase[];
  upcomingDays: PlanDayWorkout[];
};

/** Chat / feedback turn stored with the plan */
export type PlanMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

/** Full plan document persisted in SQLite */
export type SavedTrainingPlan = {
  goal: PlanGoal;
  preferences: PlanPreferences;
  plan: StructuredTrainingPlan | null;
  model: string | null;
  updatedAt: string | null;
  messages: PlanMessage[];
};

/**
 * Optional Garmin history the athlete can attach when refreshing
 * the upcoming 7-day prescription (without a full phase rebuild).
 */
export type PlanRefreshContextOptions = {
  /** Include recorded running workouts from the last 7 days */
  includeWorkouts: boolean;
  /** Include overnight sleep metrics from the last 7 days */
  includeSleep: boolean;
  /** Include HRV metrics from the last 7 days */
  includeHrv: boolean;
};

/** Default refresh toggles: workouts on, recovery signals off */
export const DEFAULT_PLAN_REFRESH_OPTIONS: PlanRefreshContextOptions = {
  includeWorkouts: true,
  includeSleep: false,
  includeHrv: false,
};

/**
 * Optional context the athlete can attach when requesting a coach
 * analysis for a single activity detail page.
 */
export type CoachAnalyseContextOptions = {
  /** Include sleep + HRV from the previous three days */
  includeHealth: boolean;
  /** Include recorded workouts from the previous three days */
  includeWorkouts: boolean;
  /**
   * Include the calendar-day prescription for the workout date.
   * Separate from a manually associated plan link (always sent when set).
   */
  includePlan: boolean;
};

/**
 * Inclusive window for offering scheduled plan days when linking a workout.
 * Yesterday + today + the next three days = five calendar days.
 */
export const WORKOUT_PLAN_LINK_WINDOW = {
  daysBefore: 1,
  daysAfter: 3,
} as const;

/** Persisted link from a Garmin activity to a plan_days prescription */
export type WorkoutPlanLink = {
  activityId: number;
  /** plan_days.planned_date (YYYY-MM-DD) */
  plannedDate: string;
};

/** Default analyse toggles: attach health, recent workouts, and today's plan */
export const DEFAULT_COACH_ANALYSE_OPTIONS: CoachAnalyseContextOptions = {
  includeHealth: true,
  includeWorkouts: true,
  includePlan: true,
};

/** Build vs near-term refresh (keep phases, retune upcoming days) */
export type PlanBuildMode = "build" | "refresh";

/** Empty goal used before the user saves anything */
export const EMPTY_PLAN_GOAL: PlanGoal = {
  eventId: null,
  eventName: "",
  eventDate: "",
  distanceKm: null,
  goalType: null,
  targetTime: "",
};

/** Default preferences before the settings popup is saved */
export const EMPTY_PLAN_PREFERENCES: PlanPreferences = {
  trainingDays: [],
  longRunDay: null,
  weeklyMileageMinKm: null,
  weeklyMileageMaxKm: null,
  agentInstruction: DEFAULT_AGENT_INSTRUCTION,
};

/** Seed draft prefs from saved preferences (used when opening the dialog) */
export function buildPlanPreferencesDraft(
  preferences: PlanPreferences,
): PlanPreferences {
  return {
    ...EMPTY_PLAN_PREFERENCES,
    ...preferences,
    trainingDays: [...preferences.trainingDays],
    agentInstruction:
      preferences.agentInstruction?.trim() ||
      EMPTY_PLAN_PREFERENCES.agentInstruction,
  };
}

/**
 * Normalize stored / form agent instruction text.
 * Blank values fall back to the built-in default principles.
 */
export function resolveAgentInstruction(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : DEFAULT_AGENT_INSTRUCTION;
}

/** Type guard for weekday values from JSON / form state */
export function isWeekday(value: string): value is Weekday {
  return (WEEKDAYS as readonly string[]).includes(value);
}

/** True when a linked race event is selected and usable for plan builds */
export function isPlanGoalReady(goal: PlanGoal): boolean {
  if (goal.eventId == null) return false;
  if (goal.eventName.trim().length === 0) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(goal.eventDate.trim())) return false;
  if (
    goal.distanceKm == null ||
    !(goal.distanceKm > 0) ||
    !Number.isFinite(goal.distanceKm)
  ) {
    return false;
  }
  // Finish-only races do not require a target clock time
  if (goal.goalType === "finish") return true;
  if (goal.goalType === "time") return isValidTargetTime(goal.targetTime);
  return false;
}

/** Accept H:MM:SS or HH:MM:SS finish times */
export function isValidTargetTime(value: string): boolean {
  return /^\d{1,2}:\d{2}:\d{2}$/.test(value.trim());
}

/** True when training days, long-run day, and mileage preference are set */
export function isPlanPreferencesReady(prefs: PlanPreferences): boolean {
  if (prefs.trainingDays.length === 0) return false;
  if (prefs.longRunDay == null || !prefs.trainingDays.includes(prefs.longRunDay)) {
    return false;
  }
  if (
    prefs.weeklyMileageMinKm == null ||
    prefs.weeklyMileageMaxKm == null ||
    prefs.weeklyMileageMinKm <= 0 ||
    prefs.weeklyMileageMaxKm < prefs.weeklyMileageMinKm
  ) {
    return false;
  }
  return true;
}

/** Goal + preferences must both be ready before Build plan is shown */
export function isPlanReadyToBuild(
  goal: PlanGoal,
  prefs: PlanPreferences,
): boolean {
  return isPlanGoalReady(goal) && isPlanPreferencesReady(prefs);
}

/** Which feature triggered an LLM call (audit log) */
export type LlmLogSource = "plan" | "coach";

/**
 * Index row for one LLM audit exchange.
 * Full prompt/response bodies live in gzip files under the garmin-data root.
 */
export type LlmLogSummary = {
  id: number;
  source: LlmLogSource;
  model: string | null;
  createdAt: string;
  /** Relative path under the garmin-data root, e.g. llm-logs/2026/12/85.txt.gz */
  bodyPath: string | null;
  /** Uncompressed UTF-8 size of the stored request text */
  requestBytes: number;
  /** Uncompressed UTF-8 size of the stored response text */
  responseBytes: number;
  /** Error message when the call failed before a usable response */
  error: string | null;
  /** Count of newMemories returned by the model for this exchange */
  newMemoryCount: number;
  /** Count of outdatedMemories the model marked for deletion */
  deletedMemoryCount: number;
};

/** One persisted LLM request/response pair, with bodies loaded for the detail view */
export type LlmLogEntry = LlmLogSummary & {
  /** Full prompt / messages text sent to the model (assembled for tool-loop rounds) */
  request: string;
  /** Raw model response content when the call succeeded */
  response: string | null;
};
