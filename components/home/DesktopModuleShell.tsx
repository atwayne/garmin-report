"use client";

import type { ReactNode } from "react";
import { HomeLeftNav } from "@/components/home/HomeLeftNav";
import type { HomeModuleId } from "@/lib/homeModule";

type DesktopModuleShellProps = {
  /** Currently highlighted left-nav leaf */
  activeModule: HomeModuleId;
  /** Fired when the athlete picks a different leaf */
  onModuleChange: (moduleId: HomeModuleId) => void;
  children: ReactNode;
};

/**
 * Shared desktop chrome: sticky left nav + main panel column.
 * Used by the home module page and activity detail so both keep the same nav.
 */
export function DesktopModuleShell({
  activeModule,
  onModuleChange,
  children,
}: DesktopModuleShellProps) {
  return (
    <main className="home home--with-nav">
      <aside className="home__modules-nav" aria-label="Modules">
        <HomeLeftNav value={activeModule} onChange={onModuleChange} />
      </aside>
      <div className="home__panels">{children}</div>
    </main>
  );
}
