"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { HomeModuleTabs } from "@/components/HomeModuleTabs";
import { PlanModule } from "@/components/PlanModule";
import {
  WorkoutsModule,
  getDefaultWorkoutRange,
  readAdvancedFilters,
  readInitialView,
} from "@/components/WorkoutsModule";
import {
  DEFAULT_HOME_MODULE,
  isHomeModuleId,
  type HomeModuleId,
} from "@/lib/homeModule";

/** Home page wrapper so useSearchParams is under Suspense */
export default function HomePage() {
  return (
    <Suspense fallback={<p className="muted">Loading report…</p>}>
      <HomePageContent />
    </Suspense>
  );
}

/** Module shell: Workouts + Plan stay mounted so switching tabs keeps state */
function HomePageContent() {
  const searchParams = useSearchParams();
  const defaultRange = useMemo(() => getDefaultWorkoutRange(), []);

  // Seed module + workout URL state once; modules keep their own state after that
  const initialModuleParam = searchParams.get("module");
  const initialModule: HomeModuleId =
    initialModuleParam && isHomeModuleId(initialModuleParam)
      ? initialModuleParam
      : DEFAULT_HOME_MODULE;

  const [activeModule, setActiveModule] =
    useState<HomeModuleId>(initialModule);

  const workoutSeeds = useMemo(
    () => ({
      from: searchParams.get("from") || defaultRange.from,
      to: searchParams.get("to") || defaultRange.to,
      view: readInitialView(searchParams),
      filters: readAdvancedFilters(searchParams),
    }),
    // Only seed from the URL on first render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <main className="home">
      <nav className="home__modules-nav" aria-label="Modules">
        <HomeModuleTabs value={activeModule} onChange={setActiveModule} />
      </nav>

      {/* Keep both panels mounted; hide the inactive one to preserve state */}
      <div
        className="home__module-panel"
        role="tabpanel"
        id="home-module-panel-workouts"
        aria-labelledby="home-module-tab-workouts"
        hidden={activeModule !== "workouts"}
      >
        <WorkoutsModule
          homeModule={activeModule}
          initialFrom={workoutSeeds.from}
          initialTo={workoutSeeds.to}
          initialView={workoutSeeds.view}
          initialFilters={workoutSeeds.filters}
        />
      </div>

      <div
        className="home__module-panel"
        role="tabpanel"
        id="home-module-panel-plan"
        aria-labelledby="home-module-tab-plan"
        hidden={activeModule !== "plan"}
      >
        <PlanModule />
      </div>
    </main>
  );
}
