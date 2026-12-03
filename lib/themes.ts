/** Supported theme identifiers shown in the theme dropdown */
export type ThemeId = "light" | "dark";

/** Theme metadata for the switcher UI */
export type ThemeDefinition = {
  id: ThemeId;
  label: string;
};

/** Extensible map of available themes (add new entries here later) */
export const THEMES: Record<ThemeId, ThemeDefinition> = {
  light: { id: "light", label: "Light" },
  dark: { id: "dark", label: "Dark" },
};

/** Ordered list for rendering the theme dropdown */
export const THEME_OPTIONS: ThemeDefinition[] = Object.values(THEMES);

/** localStorage key used to persist the user's theme choice */
export const THEME_STORAGE_KEY = "garmin-report-theme";

/** Fallback theme when nothing is stored yet */
export const DEFAULT_THEME: ThemeId = "light";

/** Type guard for values read from localStorage */
export function isThemeId(value: string): value is ThemeId {
  return value in THEMES;
}
