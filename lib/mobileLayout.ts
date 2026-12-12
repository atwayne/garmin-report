/** Phones and tablets use the dedicated mobile layout (issue #23) */
export const MOBILE_LAYOUT_MEDIA_QUERY = "(max-width: 1024px)";

/** Bottom-nav destinations on the mobile home experience */
export const MOBILE_HOME_TAB = {
  activities: "activities",
  plan: "plan",
} as const;

export type MobileHomeTabId =
  (typeof MOBILE_HOME_TAB)[keyof typeof MOBILE_HOME_TAB];

/** Ordered tab metadata for the mobile bottom navigation */
export const MOBILE_HOME_TAB_OPTIONS: {
  id: MobileHomeTabId;
  label: string;
}[] = [
  { id: MOBILE_HOME_TAB.activities, label: "Activities" },
  { id: MOBILE_HOME_TAB.plan, label: "Plan" },
];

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
