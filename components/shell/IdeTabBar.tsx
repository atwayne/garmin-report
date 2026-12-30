"use client";

import type { IdeTab } from "@/lib/ideLayout";

type IdeTabBarProps = {
  tabs: readonly IdeTab[];
  onSelect: (tabId: string) => void;
  /** Optional close handler; omitted when a tab cannot be closed */
  onClose?: (tabId: string) => void;
};

/**
 * Editor tab strip. Home modules stay mounted after first visit, so closing a
 * tab only hides it from the strip until the explorer opens it again.
 */
export function IdeTabBar({ tabs, onSelect, onClose }: IdeTabBarProps) {
  return (
    <div className="ide-tabs" role="tablist" aria-label="Open editors">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={tab.active ? "ide-tab ide-tab--active" : "ide-tab"}
        >
          <button
            type="button"
            role="tab"
            className="ide-tab__label"
            aria-selected={tab.active}
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
          {onClose && tabs.length > 1 ? (
            <button
              type="button"
              className="ide-tab__close"
              aria-label={`Close ${tab.label}`}
              onClick={() => onClose(tab.id)}
            >
              ×
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
