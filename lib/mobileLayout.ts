import { HOME_MODULES, type HomeModuleId } from "@/lib/homeModule";

/** Phones and tablets use the dedicated mobile layout (issue #23) */
export const MOBILE_LAYOUT_MEDIA_QUERY = "(max-width: 1024px)";

/**
 * Which shared home leaves appear as mobile bottom tabs, in order.
 * Mobile is a projection of HOME_MODULES — not a second destination catalog.
 * Former mobile id `activities` maps to shared leaf `workouts`.
 */
export const MOBILE_HOME_TAB_IDS = ["workouts", "plan"] as const satisfies readonly HomeModuleId[];

/** Mobile bottom-tab ids are a subset of HomeModuleId */
export type MobileHomeTabId = (typeof MOBILE_HOME_TAB_IDS)[number];

/** Default mobile tab when the shell mounts */
export const DEFAULT_MOBILE_HOME_TAB: MobileHomeTabId = "workouts";

/** Ordered tab metadata projected from the shared home module catalog */
export const MOBILE_HOME_TAB_OPTIONS: {
  id: MobileHomeTabId;
  label: string;
}[] = MOBILE_HOME_TAB_IDS.map((id) => ({
  id,
  label: HOME_MODULES[id].label,
}));

/** Type guard for values used as mobile bottom-tab selection */
export function isMobileHomeTabId(value: string): value is MobileHomeTabId {
  return (MOBILE_HOME_TAB_IDS as readonly string[]).includes(value);
}

/** Quick date-range presets for browsing recent runs on a phone */
export const MOBILE_RANGE_PRESET = {
  today: "today",
  week: "week",
  month: "month",
} as const;

export type MobileRangePresetId =
  (typeof MOBILE_RANGE_PRESET)[keyof typeof MOBILE_RANGE_PRESET];

/** Ordered range chips shown above the mobile activity list */
export const MOBILE_RANGE_PRESET_OPTIONS: {
  id: MobileRangePresetId;
  label: string;
}[] = [
  { id: MOBILE_RANGE_PRESET.today, label: "Today" },
  { id: MOBILE_RANGE_PRESET.week, label: "This week" },
  { id: MOBILE_RANGE_PRESET.month, label: "This month" },
];
