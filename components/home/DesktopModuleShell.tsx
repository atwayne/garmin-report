"use client";

import { useState, type ReactNode } from "react";
import { HomeLeftNav } from "@/components/home/HomeLeftNav";
import { IdeActivityRail } from "@/components/shell/IdeActivityRail";
import { IdeStatusBar } from "@/components/shell/IdeStatusBar";
import { IdeTabBar } from "@/components/shell/IdeTabBar";
import { IdeTitleBar } from "@/components/shell/IdeTitleBar";
import { HOME_MODULES, type HomeModuleId } from "@/lib/homeModule";
import {
  breadcrumbForModule,
  defaultModuleForRail,
  railIdForModule,
  type IdeRailId,
  type IdeTab,
} from "@/lib/ideLayout";

type DesktopModuleShellProps = {
  /** Currently highlighted left-nav leaf */
  activeModule: HomeModuleId;
  /** Fired when the athlete picks a different leaf */
  onModuleChange: (moduleId: HomeModuleId) => void;
  children: ReactNode;
  /** Open editor tabs; defaults to the active module only */
  tabs?: readonly IdeTab[];
  /** Fired when a tab label is clicked */
  onTabSelect?: (tabId: string) => void;
  /** Fired when a tab close button is clicked */
  onTabClose?: (tabId: string) => void;
  /** Extra breadcrumb after the module trail, e.g. an activity name */
  editorCrumb?: string;
  /** Status-bar label; defaults to the active module name */
  statusLabel?: string;
};

/**
 * Desktop IDE chrome: title bar, activity rail, explorer, tabs, editor, status.
 * Used by the home module page and activity detail so both keep the same nav.
 */
export function DesktopModuleShell({
  activeModule,
  onModuleChange,
  children,
  tabs,
  onTabSelect,
  onTabClose,
  editorCrumb,
  statusLabel,
}: DesktopModuleShellProps) {
  // Explorer starts open, matching the WordPress VS Code workspace
  const [explorerOpen, setExplorerOpen] = useState(true);
  const activeRail = railIdForModule(activeModule);
  const crumbs = [
    ...breadcrumbForModule(activeModule),
    ...(editorCrumb ? [editorCrumb] : []),
  ];
  const editorTabs: readonly IdeTab[] = tabs ?? [
    {
      id: activeModule,
      label: HOME_MODULES[activeModule].label,
      active: true,
    },
  ];

  /** Rail click: keep the current leaf when it already belongs to that group */
  const handleRailSelect = (railId: IdeRailId) => {
    setExplorerOpen(true);
    if (railIdForModule(activeModule) === railId) return;
    onModuleChange(defaultModuleForRail(railId));
  };

  return (
    <div
      className={
        explorerOpen ? "ide" : "ide ide--explorer-collapsed"
      }
    >
      <IdeTitleBar crumbs={crumbs} />
      <div className="ide-body">
        <IdeActivityRail
          activeRail={activeRail}
          explorerOpen={explorerOpen}
          onToggleExplorer={() => setExplorerOpen((open) => !open)}
          onSelectRail={handleRailSelect}
        />
        <aside
          className="ide-explorer"
          aria-label="Explorer"
          hidden={!explorerOpen}
        >
          <div className="ide-explorer__title">Explorer</div>
          <HomeLeftNav value={activeModule} onChange={onModuleChange} />
        </aside>
        <section className="ide-editor">
          <IdeTabBar
            tabs={editorTabs}
            onSelect={(tabId) => {
              if (onTabSelect) onTabSelect(tabId);
              else onModuleChange(tabId as HomeModuleId);
            }}
            onClose={onTabClose}
          />
          <div className="ide-editor__content">{children}</div>
        </section>
      </div>
      <IdeStatusBar
        label={statusLabel ?? HOME_MODULES[activeModule].label}
      />
    </div>
  );
}
