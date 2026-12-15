/** Top-level home page modules (tabs) */
export type HomeModuleId =
  | "today"
  | "workouts"
  | "goals"
  | "log"
  | "health"
  | "plan"
  | "events"
  | "fueling"
  | "coach";

/** Module metadata for the tab UI */
export type HomeModuleDefinition = {
  id: HomeModuleId;
  label: string;
};

/** Extensible map of available home modules */
export const HOME_MODULES: Record<HomeModuleId, HomeModuleDefinition> = {
  today: { id: "today", label: "Today" },
  workouts: { id: "workouts", label: "Workouts" },
  goals: { id: "goals", label: "Goals" },
  log: { id: "log", label: "Log" },
  health: { id: "health", label: "Health" },
  events: { id: "events", label: "Events" },
  fueling: { id: "fueling", label: "Fueling" },
  plan: { id: "plan", label: "Plan" },
  coach: { id: "coach", label: "Coach" },
};

/** Ordered list for rendering the module tabs (Today first for morning check-in) */
export const HOME_MODULE_OPTIONS: HomeModuleDefinition[] = [
  HOME_MODULES.today,
  HOME_MODULES.workouts,
  HOME_MODULES.goals,
  HOME_MODULES.log,
  HOME_MODULES.health,
  HOME_MODULES.events,
  HOME_MODULES.fueling,
  HOME_MODULES.plan,
  HOME_MODULES.coach,
];

/** Default module when nothing is selected yet */
export const DEFAULT_HOME_MODULE: HomeModuleId = "workouts";

/** Type guard for values read from URL or storage */
export function isHomeModuleId(value: string): value is HomeModuleId {
  return value in HOME_MODULES;
}
