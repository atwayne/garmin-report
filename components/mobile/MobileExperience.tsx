"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { MobileActivities } from "@/components/mobile/MobileActivities";
import { MobileActivityDetail } from "@/components/mobile/MobileActivityDetail";
import { MobilePlan } from "@/components/mobile/MobilePlan";
import { ThemeSwitcher } from "@/components/shell/ThemeSwitcher";
import { HOME_MODULES } from "@/lib/homeModule";
import {
  DEFAULT_MOBILE_HOME_TAB,
  MOBILE_HOME_TAB_OPTIONS,
  type MobileHomeTabId,
} from "@/lib/mobileLayout";

/** Extract a numeric activity id from `/activities/:id` */
function readActivityId(pathname: string): string | null {
  const match = /^\/activities\/([^/]+)\/?$/.exec(pathname);
  return match?.[1] ?? null;
}

/**
 * Mobile home panels keyed by projected HomeModuleId leaves.
 * Keep in sync with MOBILE_HOME_TAB_IDS — TypeScript enforces every tab id.
 */
const MOBILE_HOME_PANELS: Record<MobileHomeTabId, () => ReactNode> = {
  workouts: () => <MobileActivities />,
  plan: () => <MobilePlan />,
};

/**
 * Distinct phone/tablet shell: compact header, stacked content, bottom tabs.
 * Desktop pages stay unmounted while this experience is active.
 * Bottom tabs project shared HomeModuleId leaves (see MOBILE_HOME_TAB_IDS).
 */
export function MobileExperience() {
  const pathname = usePathname();
  const activityId = readActivityId(pathname);
  const [tab, setTab] = useState<MobileHomeTabId>(DEFAULT_MOBILE_HOME_TAB);
  const isHistory = pathname.startsWith("/llm-history");
  const showTabs = activityId == null && !isHistory;
  // Default tab label for “back to home” copy (workouts projection)
  const homeTabLabel = HOME_MODULES[DEFAULT_MOBILE_HOME_TAB].label;

  return (
    <div className="mobile-root">
      <header className="mobile-header">
        <div>
          <p className="mobile-header__eyebrow">Garmin Running Report</p>
          <h1 className="mobile-header__title">
            {activityId ? "Activity" : HOME_MODULES[tab].label}
          </h1>
        </div>
        <ThemeSwitcher />
      </header>

      <main className="mobile-main">
        {activityId ? (
          <MobileActivityDetail activityId={activityId} />
        ) : isHistory ? (
          <section className="mobile-card">
            <h2 className="mobile-card__title">LLM history</h2>
            <p className="muted">
              Chat history is available in the desktop layout on a larger
              screen.
            </p>
            <Link className="mobile-back" href="/">
              ← Back to {homeTabLabel}
            </Link>
          </section>
        ) : (
          MOBILE_HOME_PANELS[tab]()
        )}
      </main>

      {showTabs ? (
        <nav className="mobile-tabs" aria-label="Mobile sections">
          {MOBILE_HOME_TAB_OPTIONS.map((option) => {
            const selected = option.id === tab;
            return (
              <button
                key={option.id}
                type="button"
                className={
                  selected
                    ? "mobile-tabs__btn mobile-tabs__btn--active"
                    : "mobile-tabs__btn"
                }
                aria-current={selected ? "page" : undefined}
                onClick={() => setTab(option.id)}
              >
                {option.label}
              </button>
            );
          })}
        </nav>
      ) : (
        <nav className="mobile-tabs" aria-label="Mobile sections">
          {MOBILE_HOME_TAB_OPTIONS.map((option) => (
            <Link
              key={option.id}
              className="mobile-tabs__btn"
              href="/"
              onClick={() => setTab(option.id)}
            >
              {option.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
