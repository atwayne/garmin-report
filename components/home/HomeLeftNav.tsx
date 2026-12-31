"use client";

import { useState } from "react";
import { ChevronIcon } from "@/components/ui/icons";
import {
  HomeNavGroupIcon,
  HomeNavModuleIcon,
} from "@/components/ui/navIcons";
import {
  findHomeNavGroupId,
  HOME_MODULES,
  HOME_NAV_TREE,
  type HomeModuleId,
  type HomeNavGroupId,
} from "@/lib/homeModule";

type HomeLeftNavProps = {
  value: HomeModuleId;
  onChange: (moduleId: HomeModuleId) => void;
};

/** Chevron that rotates when an L1 group is expanded */
function NavChevron({ expanded }: { expanded: boolean }) {
  return (
    <ChevronIcon
      direction="right"
      size={12}
      className={
        expanded
          ? "home-nav__chevron home-nav__chevron--expanded"
          : "home-nav__chevron"
      }
    />
  );
}

/** Explorer folders start open so the workspace tree is visible at a glance */
const DEFAULT_EXPANDED_GROUPS: ReadonlySet<HomeNavGroupId> = new Set([
  "activity",
  "training",
  "health",
  "coach",
]);

/**
 * Desktop explorer tree: L1 folders with L2 leaves (issue #35).
 * Today is a direct file; other modules live under Activity / Training /
 * Health / Coach folders (including LLM History). Mobile bottom tabs are
 * unchanged elsewhere.
 */
export function HomeLeftNav({ value, onChange }: HomeLeftNavProps) {
  // Group that owns the active leaf is always expanded (keeps aria targets mounted)
  const activeGroupId = findHomeNavGroupId(value);
  // Athlete-toggled expand set; seeded so Activity / Training / Coach open by default
  const [userExpanded, setUserExpanded] = useState<
    ReadonlySet<HomeNavGroupId>
  >(() => new Set(DEFAULT_EXPANDED_GROUPS));

  /** Whether an L1 group should show its L2 children */
  const isGroupExpanded = (groupId: HomeNavGroupId) =>
    groupId === activeGroupId || userExpanded.has(groupId);

  /** Toggle a non-active group; the active leaf's group cannot collapse */
  const toggleGroup = (groupId: HomeNavGroupId) => {
    if (groupId === activeGroupId) return;
    setUserExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  return (
    <nav className="home-nav" aria-label="Home modules">
      <ul className="home-nav__list" role="list">
        {HOME_NAV_TREE.map((node) => {
          if (node.kind === "leaf") {
            const selected = node.id === value;
            const def = HOME_MODULES[node.id];
            return (
              <li key={node.id} className="home-nav__item">
                <button
                  type="button"
                  id={`home-module-tab-${node.id}`}
                  className={
                    selected
                      ? "home-nav__link home-nav__link--active"
                      : "home-nav__link"
                  }
                  aria-current={selected ? "page" : undefined}
                  onClick={() => onChange(node.id)}
                >
                  {/* Per-module glyph replaces the shared file icon */}
                  <HomeNavModuleIcon
                    moduleId={node.id}
                    size={14}
                    className="home-nav__icon"
                  />
                  {def.label}
                </button>
              </li>
            );
          }

          const expanded = isGroupExpanded(node.id);
          const groupOwnsActive = activeGroupId === node.id;
          const submenuId = `home-nav-submenu-${node.id}`;

          return (
            <li key={node.id} className="home-nav__item home-nav__item--group">
              <button
                type="button"
                className={
                  groupOwnsActive
                    ? "home-nav__group home-nav__group--active"
                    : "home-nav__group"
                }
                aria-expanded={expanded}
                aria-controls={submenuId}
                onClick={() => toggleGroup(node.id)}
              >
                {/* Folder glyph matches the activity-rail icon for this group */}
                <HomeNavGroupIcon
                  groupId={node.id}
                  size={14}
                  className="home-nav__icon"
                />
                <span className="home-nav__group-label">{node.label}</span>
                <NavChevron expanded={expanded} />
              </button>

              {expanded ? (
                <ul
                  id={submenuId}
                  className="home-nav__submenu"
                  role="list"
                >
                  {node.children.map((childId) => {
                    const selected = childId === value;
                    const def = HOME_MODULES[childId];
                    return (
                      <li key={childId}>
                        <button
                          type="button"
                          id={`home-module-tab-${childId}`}
                          className={
                            selected
                              ? "home-nav__link home-nav__link--child home-nav__link--active"
                              : "home-nav__link home-nav__link--child"
                          }
                          aria-current={selected ? "page" : undefined}
                          onClick={() => onChange(childId)}
                        >
                          {/* Per-module glyph replaces the shared file icon */}
                          <HomeNavModuleIcon
                            moduleId={childId}
                            size={14}
                            className="home-nav__icon"
                          />
                          {def.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
