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

/** Race / event goal for the overall training plan */
export type PlanGoal = {
  eventName: string;
  /** ISO date YYYY-MM-DD */
  eventDate: string;
  /** Target finish time as H:MM:SS or HH:MM:SS */
  targetTime: string;
};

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

/** Empty goal used before the user saves anything */
export const EMPTY_PLAN_GOAL: PlanGoal = {
  eventName: "",
  eventDate: "",
  targetTime: "",
};

/** Default preferences before the settings popup is saved */
export const EMPTY_PLAN_PREFERENCES: PlanPreferences = {
  trainingDays: [],
  longRunDay: null,
  weeklyMileageMinKm: null,
  weeklyMileageMaxKm: null,
};

/** Type guard for weekday values from JSON / form state */
export function isWeekday(value: string): value is Weekday {
  return (WEEKDAYS as readonly string[]).includes(value);
}

/** True when the race goal fields are filled enough to build a plan */
export function isPlanGoalReady(goal: PlanGoal): boolean {
  return (
    goal.eventName.trim().length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(goal.eventDate.trim()) &&
    isValidTargetTime(goal.targetTime)
  );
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
