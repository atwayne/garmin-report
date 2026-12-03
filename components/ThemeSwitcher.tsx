"use client";

import { THEME_OPTIONS, type ThemeId } from "@/lib/themes";
import { useTheme } from "./ThemeProvider";

/** Dropdown that switches between registered themes */
export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <label className="theme-switcher">
      <span className="theme-switcher__label">Theme</span>
      <select
        className="theme-switcher__select"
        value={theme}
        onChange={(event) => setTheme(event.target.value as ThemeId)}
        aria-label="Color theme"
      >
        {THEME_OPTIONS.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
