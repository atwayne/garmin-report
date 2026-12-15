"use client";

import { useState } from "react";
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
    <svg
      className={
        expanded
          ? "home-nav__chevron home-nav__chevron--expanded"
          : "home-nav__chevron"
      }
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4.5 2.5 8 6l-3.5 3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** L1 groups that start open; Health stays folded until opened or selected */
const DEFAULT_EXPANDED_GROUPS: ReadonlySet<HomeNavGroupId> = new Set([
  "activity",
  "training",
  "coach",
]);

/**
 * Desktop left navigation: L1 groups with L2 leaves (issue #35).
 * Today is a direct leaf; other modules live under Activity / Training /
 * Health / Coach submenus (including LLM History). Mobile bottom tabs are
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
