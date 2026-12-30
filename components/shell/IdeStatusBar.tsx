"use client";

import { useTheme } from "@/components/shell/ThemeProvider";

type IdeStatusBarProps = {
  /** Left-side status copy, usually the active module or activity */
  label: string;
};

/**
 * Bottom status bar: current editor, theme, and a static encoding hint
 * so the desktop chrome matches a VS Code workspace.
 */
export function IdeStatusBar({ label }: IdeStatusBarProps) {
  const { theme } = useTheme();

  return (
    <footer className="ide-status">
      <span className="ide-status__item">{label}</span>
      <span className="ide-status__spacer" />
      <span className="ide-status__item">{theme === "dark" ? "Dark" : "Light"}</span>
      <span className="ide-status__item">UTF-8</span>
      <span className="ide-status__item">Garmin</span>
    </footer>
  );
}
