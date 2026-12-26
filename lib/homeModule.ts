/** Leaf destinations on the desktop home page (URL `module` values) */
export type HomeModuleId =
  | "today"
  | "workouts"
  | "charts"
  | "log"
  | "plan"
  | "goals"
  | "events"
  | "fueling"
  | "hrv"
  | "sleep"
  | "body-battery"
  | "resting-hr"
  | "vo2-max"
  | "ask-coach"
  | "period-reviews"
  | "training-memories"
  | "llm-history"
  | "settings";

/** L1 groups that expand to L2 leaves in the desktop left nav */
export type HomeNavGroupId = "activity" | "training" | "health" | "coach";

/** Module metadata for nav labels and back-link copy */
export type HomeModuleDefinition = {
  id: HomeModuleId;
  label: string;
};

/** One L1 row: either a direct leaf (Today) or an expandable group */
export type HomeNavNode =
  | { kind: "leaf"; id: HomeModuleId }
  | {
      kind: "group";
      id: HomeNavGroupId;
      label: string;
      children: readonly HomeModuleId[];
    };

/** Extensible map of available home leaves */
export const HOME_MODULES: Record<HomeModuleId, HomeModuleDefinition> = {
  today: { id: "today", label: "Today" },
  workouts: { id: "workouts", label: "Workouts" },
  charts: { id: "charts", label: "Charts" },
  // Former Log module; id kept for deep links, label renamed per issue #35
  log: { id: "log", label: "Calendar" },
  plan: { id: "plan", label: "Plan" },
  goals: { id: "goals", label: "Goals" },
  events: { id: "events", label: "Events" },
  fueling: { id: "fueling", label: "Fueling" },
  hrv: { id: "hrv", label: "HRV" },
  sleep: { id: "sleep", label: "Sleep" },
  "body-battery": { id: "body-battery", label: "Body Battery" },
  "resting-hr": { id: "resting-hr", label: "Resting HR" },
  "vo2-max": { id: "vo2-max", label: "VO₂ Max" },
  "ask-coach": { id: "ask-coach", label: "Ask Coach" },
  // On-demand weekly / monthly coaching write-ups
  "period-reviews": { id: "period-reviews", label: "Period Reviews" },
  "training-memories": {
    id: "training-memories",
    label: "Training Memories",
  },
  // Readonly coach-model audit log (former /llm-history page)
  "llm-history": { id: "llm-history", label: "LLM History" },
  // App-wide preferences (LLM section today)
  settings: { id: "settings", label: "Settings" },
};

/**
 * Desktop left-nav shape (issue #35).
 * Order: Today → Activity → Training → Health → Coach
 */
export const HOME_NAV_TREE: readonly HomeNavNode[] = [
  { kind: "leaf", id: "today" },
  {
    kind: "group",
    id: "activity",
    label: "Activity",
    children: ["workouts", "charts", "log"],
  },
  {
    kind: "group",
    id: "training",
    label: "Training",
    children: ["plan", "goals", "events", "fueling"],
  },
  {
    kind: "group",
    id: "health",
    label: "Health",
    children: ["hrv", "sleep", "body-battery", "resting-hr", "vo2-max"],
  },
  {
    kind: "group",
    id: "coach",
    label: "Coach",
    // Ask/Memories share CoachModule; reviews and LLM History are standalone
    children: [
      "ask-coach",
      "period-reviews",
      "training-memories",
      "llm-history",
    ],
  },
  // Direct leaf at the bottom of the nav, like Today at the top
  { kind: "leaf", id: "settings" },
];

/** Flat leaf order derived from the nav tree (panel mount order) */
export const HOME_MODULE_OPTIONS: HomeModuleDefinition[] = HOME_NAV_TREE.flatMap(
  (node) => {
    if (node.kind === "leaf") return [HOME_MODULES[node.id]];
    return node.children.map((id) => HOME_MODULES[id]);
  },
);

/** Default leaf when nothing is selected yet */
export const DEFAULT_HOME_MODULE: HomeModuleId = "workouts";

/** Health chart leaves share one HealthModule instance */
export const HEALTH_MODULE_IDS = [
  "hrv",
  "sleep",
  "body-battery",
  "resting-hr",
  "vo2-max",
] as const satisfies readonly HomeModuleId[];

export type HealthModuleId = (typeof HEALTH_MODULE_IDS)[number];

/** Coach submenu leaves share one CoachModule instance */
export const COACH_MODULE_IDS = [
  "ask-coach",
  "training-memories",
] as const satisfies readonly HomeModuleId[];

export type CoachModuleId = (typeof COACH_MODULE_IDS)[number];

/** Retired module ids still accepted from bookmarks / back links */
const LEGACY_HOME_MODULE_ALIASES: Record<string, HomeModuleId> = {
  // Stacked Health page → first Health chart leaf
  health: "hrv",
  // Combined Coach page → Ask Coach composer
  coach: "ask-coach",
};

/** Type guard for current leaf ids (excludes legacy aliases) */
export function isHomeModuleId(value: string): value is HomeModuleId {
  return value in HOME_MODULES;
}

/** Whether the leaf is one of the per-chart Health destinations */
export function isHealthModuleId(value: string): value is HealthModuleId {
  return (HEALTH_MODULE_IDS as readonly string[]).includes(value);
}

/** Whether the leaf is an Ask Coach / Training Memories destination (shared CoachModule) */
export function isCoachModuleId(value: string): value is CoachModuleId {
  return (COACH_MODULE_IDS as readonly string[]).includes(value);
}

/**
 * Resolve a URL `module` value to a current leaf.
 * Accepts live ids plus legacy aliases (`health`, `coach`).
 */
export function resolveHomeModuleId(
  value: string | null | undefined,
): HomeModuleId | null {
  if (!value) return null;
  if (isHomeModuleId(value)) return value;
  return LEGACY_HOME_MODULE_ALIASES[value] ?? null;
}

/**
 * Resolve the initial home leaf from URL search params.
 * `module=workouts&view=chart` migrates to the Charts leaf.
 */
export function resolveInitialHomeModule(
  searchParams: URLSearchParams,
): HomeModuleId {
  const rawModule = searchParams.get("module");
  const resolved = resolveHomeModuleId(rawModule) ?? DEFAULT_HOME_MODULE;

  // Former Workouts chart toggle is now its own Activity → Charts leaf
  if (resolved === "workouts" && searchParams.get("view") === "chart") {
    return "charts";
  }

  return resolved;
}

/** Find which L1 group owns a leaf, if any (Today has none) */
export function findHomeNavGroupId(
  moduleId: HomeModuleId,
): HomeNavGroupId | null {
  for (const node of HOME_NAV_TREE) {
    if (node.kind === "group" && node.children.includes(moduleId)) {
      return node.id;
    }
  }
  return null;
}
