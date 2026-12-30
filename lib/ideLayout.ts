import {
  findHomeNavGroupId,
  HOME_MODULES,
  HOME_NAV_TREE,
  type HomeModuleId,
  type HomeNavGroupId,
} from "@/lib/homeModule";

/** Activity-rail destinations: top-level leaves plus L1 explorer groups */
export type IdeRailId = "today" | HomeNavGroupId | "settings";

/** One editor tab in the desktop IDE chrome */
export type IdeTab = {
  /** Stable tab id: a home module id, or `activity` on the detail page */
  id: string;
  label: string;
  active: boolean;
};

/** Rail icons shown above Settings */
export const IDE_RAIL_TOP: readonly IdeRailId[] = [
  "today",
  "activity",
  "training",
  "health",
  "coach",
];

/** Settings sits at the bottom of the activity rail, like VS Code */
export const IDE_RAIL_BOTTOM: readonly IdeRailId[] = ["settings"];

/** Accessible labels for activity-rail buttons */
export const IDE_RAIL_LABELS: Record<IdeRailId, string> = {
  today: "Today",
  activity: "Activity",
  training: "Training",
  health: "Health",
  coach: "Coach",
  settings: "Settings",
};

/** First leaf opened when an L1 rail group is chosen */
const GROUP_DEFAULT_LEAF: Record<HomeNavGroupId, HomeModuleId> = {
  activity: "workouts",
  training: "plan",
  health: "hrv",
  coach: "ask-coach",
};

/** Resolve the home leaf a rail button should open */
export function defaultModuleForRail(railId: IdeRailId): HomeModuleId {
  if (railId === "today" || railId === "settings") return railId;
  return GROUP_DEFAULT_LEAF[railId];
}

/** Which rail button owns the current home leaf */
export function railIdForModule(moduleId: HomeModuleId): IdeRailId {
  if (moduleId === "today" || moduleId === "settings") return moduleId;
  return findHomeNavGroupId(moduleId) ?? "activity";
}

/** Breadcrumb segments for the title bar, e.g. ["activity", "workouts"] */
export function breadcrumbForModule(moduleId: HomeModuleId): string[] {
  const groupId = findHomeNavGroupId(moduleId);
  const leaf = HOME_MODULES[moduleId].label;
  if (!groupId) return [leaf];
  const group = HOME_NAV_TREE.find(
    (node) => node.kind === "group" && node.id === groupId,
  );
  const groupLabel = group && group.kind === "group" ? group.label : groupId;
  return [groupLabel, leaf];
}
