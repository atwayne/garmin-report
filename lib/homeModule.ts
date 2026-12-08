/** Top-level home page modules (tabs) */
export type HomeModuleId = "workouts" | "health" | "plan";

/** Module metadata for the tab UI */
export type HomeModuleDefinition = {
  id: HomeModuleId;
  label: string;
};

/** Extensible map of available home modules */
export const HOME_MODULES: Record<HomeModuleId, HomeModuleDefinition> = {
  workouts: { id: "workouts", label: "Workouts" },
  health: { id: "health", label: "Health" },
  plan: { id: "plan", label: "Plan" },
};

/** Ordered list for rendering the module tabs */
export const HOME_MODULE_OPTIONS: HomeModuleDefinition[] =
  Object.values(HOME_MODULES);

/** Default module when nothing is selected yet */
export const DEFAULT_HOME_MODULE: HomeModuleId = "workouts";

/** Type guard for values read from URL or storage */
export function isHomeModuleId(value: string): value is HomeModuleId {
  return value in HOME_MODULES;
}
