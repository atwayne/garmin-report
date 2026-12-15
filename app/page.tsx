"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getDefaultHealthRange } from "@/components/health/HealthModule";
import { HomeModuleTabs } from "@/components/home/HomeModuleTabs";
import {
  getDefaultWorkoutRange,
  readAdvancedFilters,
  readInitialView,
} from "@/components/workouts/WorkoutsModule";
import {
  DEFAULT_HOME_MODULE,
  isHomeModuleId,
  type HomeModuleId,
} from "@/lib/homeModule";
import { HOME_MODULE_PANELS } from "@/components/home/homeModulePanels";
import { setHomeModuleInUrl } from "@/lib/homeUrl";

/** Home page wrapper so useSearchParams is under Suspense */
export default function HomePage() {
  return (
    <Suspense fallback={<p className="muted">Loading report…</p>}>
      <HomePageContent />
    </Suspense>
  );
}

/** Module shell: panels stay mounted so switching tabs keeps state */
function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const defaultWorkoutRange = useMemo(() => getDefaultWorkoutRange(), []);
  const defaultHealthRange = useMemo(() => getDefaultHealthRange(), []);

  // Seed module + date URL state once; modules keep their own state after that
  const initialModuleParam = searchParams.get("module");
  const initialModule: HomeModuleId =
    initialModuleParam && isHomeModuleId(initialModuleParam)
      ? initialModuleParam
      : DEFAULT_HOME_MODULE;

  const [activeModule, setActiveModule] =
    useState<HomeModuleId>(initialModule);

  // Page owns `module` on first load so `/` gains a stable bookmarkable value
  useEffect(() => {
    setHomeModuleInUrl(router, activeModule);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed once on mount
  }, []);

  /** Keep `module` in the address bar in sync for every tab switch */
  const handleModuleChange = (moduleId: HomeModuleId) => {
    setActiveModule(moduleId);
    setHomeModuleInUrl(router, moduleId);
  };

  const workoutSeeds = useMemo(
    () => ({
      from: searchParams.get("from") || defaultWorkoutRange.from,
      to: searchParams.get("to") || defaultWorkoutRange.to,
      view: readInitialView(searchParams),
      filters: readAdvancedFilters(searchParams),
    }),
    // Only seed from the URL on first render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const healthSeeds = useMemo(
    () => ({
      // When landing on Health, reuse URL from/to; otherwise start on this month
      from:
        initialModule === "health" && searchParams.get("from")
          ? searchParams.get("from")!
          : defaultHealthRange.from,
      to:
        initialModule === "health" && searchParams.get("to")
          ? searchParams.get("to")!
          : defaultHealthRange.to,
    }),
    // Only seed from the URL on first render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <main className="home">
      <nav className="home__modules-nav" aria-label="Modules">
        <HomeModuleTabs value={activeModule} onChange={handleModuleChange} />
      </nav>

      {/* Keep panels mounted; hide the inactive ones to preserve state */}
      {HOME_MODULE_PANELS.map((panel) => (
        <div
          key={panel.id}
          className="home__module-panel"
          role="tabpanel"
          id={`home-module-panel-${panel.id}`}
          aria-labelledby={`home-module-tab-${panel.id}`}
          hidden={activeModule !== panel.id}
        >
          {panel.render({
            active: activeModule === panel.id,
            workoutSeeds,
            healthSeeds,
          })}
        </div>
      ))}
    </main>
  );
}
