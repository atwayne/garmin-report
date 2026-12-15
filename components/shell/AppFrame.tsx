"use client";

import dynamic from "next/dynamic";
import { useEffect, useSyncExternalStore } from "react";
import { ThemeSwitcher } from "@/components/shell/ThemeSwitcher";
import { MOBILE_LAYOUT_MEDIA_QUERY } from "@/lib/mobileLayout";

/** Desktop users should not download the mobile experience tree */
const MobileExperience = dynamic(
  () =>
    import("@/components/mobile/MobileExperience").then(
      (mod) => mod.MobileExperience,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="layout-boot-mobile" role="status">
        Loading…
      </div>
    ),
  },
);

type LayoutMode = "pending" | "mobile" | "desktop";

type AppFrameProps = {
  children: React.ReactNode;
};

/** Subscribe to viewport changes for the phone/tablet layout switch */
function subscribeMobileLayout(onStoreChange: () => void) {
  const media = window.matchMedia(MOBILE_LAYOUT_MEDIA_QUERY);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

/** Current client layout from the viewport media query */
function getMobileLayoutSnapshot(): LayoutMode {
  return window.matchMedia(MOBILE_LAYOUT_MEDIA_QUERY).matches
    ? "mobile"
    : "desktop";
}

/** Server / hydration snapshot stays pending until the client viewport is known */
function getMobileLayoutServerSnapshot(): LayoutMode {
  return "pending";
}

/**
 * Chooses the desktop report chrome or the dedicated mobile experience.
 * Starts pending so server HTML matches the first client render.
 */
export function AppFrame({ children }: AppFrameProps) {
  const layout = useSyncExternalStore(
    subscribeMobileLayout,
    getMobileLayoutSnapshot,
    getMobileLayoutServerSnapshot,
  );

  useEffect(() => {
    // Lets CSS target the active layout without changing desktop rules
    document.documentElement.dataset.layout =
      layout === "mobile" ? "mobile" : "desktop";
  }, [layout]);

  if (layout === "mobile") {
    return <MobileExperience />;
  }

  return (
    <>
      {/* Shown only on narrow viewports before the media query resolves */}
      {layout === "pending" ? (
        <div className="layout-boot-mobile" role="status">
          Loading…
        </div>
      ) : null}
      <div
        className={
          layout === "pending"
            ? "app-shell app-shell--desktop app-shell--boot"
            : "app-shell app-shell--desktop"
        }
      >
        <header className="app-header">
          <div>
            <h1 className="app-header__title">Garmin Running Report</h1>
            <p className="app-header__subtitle">
              Distance, pace, and effort from your local Garmin database
            </p>
          </div>
          <div className="app-header__actions">
            <ThemeSwitcher />
          </div>
        </header>
        {children}
      </div>
    </>
  );
}
