"use client";

import type { ReactNode } from "react";
import {
  ActivityIcon,
  CoachIcon,
  ExplorerIcon,
  HealthIcon,
  SettingsIcon,
  TodayIcon,
  TrainingIcon,
} from "@/components/ui/icons";
import {
  IDE_RAIL_BOTTOM,
  IDE_RAIL_LABELS,
  IDE_RAIL_TOP,
  type IdeRailId,
} from "@/lib/ideLayout";

type IdeActivityRailProps = {
  /** Currently highlighted rail destination */
  activeRail: IdeRailId;
  /** Whether the explorer sidebar is visible */
  explorerOpen: boolean;
  /** Toggle the explorer sidebar */
  onToggleExplorer: () => void;
  /** Open a rail destination (group default leaf or Today / Settings) */
  onSelectRail: (railId: IdeRailId) => void;
};

/** Map a rail id to its shared icon component */
function railIcon(railId: IdeRailId): ReactNode {
  const size = 22;
  switch (railId) {
    case "today":
      return <TodayIcon size={size} />;
    case "activity":
      return <ActivityIcon size={size} />;
    case "training":
      return <TrainingIcon size={size} />;
    case "health":
      return <HealthIcon size={size} />;
    case "coach":
      return <CoachIcon size={size} />;
    case "settings":
      return <SettingsIcon size={size} />;
  }
}

/** One activity-rail icon button */
function RailButton({
  railId,
  active,
  onSelect,
}: {
  railId: IdeRailId;
  active: boolean;
  onSelect: (railId: IdeRailId) => void;
}) {
  const label = IDE_RAIL_LABELS[railId];
  return (
    <button
      type="button"
      className={
        active ? "ide-rail__btn ide-rail__btn--active" : "ide-rail__btn"
      }
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={() => onSelect(railId)}
    >
      {railIcon(railId)}
    </button>
  );
}

/**
 * Narrow VS Code activity bar: explorer toggle, module groups, Settings.
 * Clicking a group opens that folder's default leaf in the editor.
 */
export function IdeActivityRail({
  activeRail,
  explorerOpen,
  onToggleExplorer,
  onSelectRail,
}: IdeActivityRailProps) {
  return (
    <nav className="ide-rail" aria-label="Activity bar">
      <button
        type="button"
        className={
          explorerOpen
            ? "ide-rail__btn ide-rail__btn--active"
            : "ide-rail__btn"
        }
        aria-label="Toggle explorer"
        aria-pressed={explorerOpen}
        title="Explorer"
        onClick={onToggleExplorer}
      >
        <ExplorerIcon size={22} />
      </button>
      <div className="ide-rail__group">
        {IDE_RAIL_TOP.map((railId) => (
          <RailButton
            key={railId}
            railId={railId}
            active={activeRail === railId}
            onSelect={onSelectRail}
          />
        ))}
      </div>
      <div className="ide-rail__spacer" />
      {IDE_RAIL_BOTTOM.map((railId) => (
        <RailButton
          key={railId}
          railId={railId}
          active={activeRail === railId}
          onSelect={onSelectRail}
        />
      ))}
    </nav>
  );
}
