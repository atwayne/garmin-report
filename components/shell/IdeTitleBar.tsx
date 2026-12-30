"use client";

import { ThemeSwitcher } from "@/components/shell/ThemeSwitcher";

type IdeTitleBarProps = {
  /** Breadcrumb trail shown after the app name */
  crumbs: readonly string[];
};

/**
 * VS Code-style title bar: brand, breadcrumb, and theme switcher.
 * Desktop only; mobile keeps its own compact header.
 */
export function IdeTitleBar({ crumbs }: IdeTitleBarProps) {
  return (
    <header className="ide-titlebar">
      <div className="ide-titlebar__brand">
        <span className="ide-titlebar__mark" aria-hidden="true">
          GR
        </span>
        <h1 className="ide-titlebar__title">Garmin Running Report</h1>
      </div>
      <p className="ide-titlebar__crumbs">
        {crumbs.map((crumb, index) => (
          <span key={`${crumb}-${index}`}>
            {index > 0 ? (
              <span className="ide-titlebar__sep" aria-hidden="true">
                {" "}
                ›{" "}
              </span>
            ) : null}
            {crumb}
          </span>
        ))}
      </p>
      <div className="ide-titlebar__actions">
        <ThemeSwitcher />
      </div>
    </header>
  );
}
