"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CoachModule } from "@/components/CoachModule";
import { EventsModule } from "@/components/EventsModule";
import { FuelingModule } from "@/components/FuelingModule";
import { GoalsModule } from "@/components/GoalsModule";
import {
  HealthModule,
  getDefaultHealthRange,
} from "@/components/HealthModule";
import { HomeModuleTabs } from "@/components/HomeModuleTabs";
import { PlanModule } from "@/components/PlanModule";
import { TrainingLogModule } from "@/components/TrainingLogModule";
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
        id="home-module-panel-goals"
        aria-labelledby="home-module-tab-goals"
        hidden={activeModule !== "goals"}
      >
        <GoalsModule homeModule={activeModule} />
      </div>

      <div
        className="home__module-panel"
        role="tabpanel"
        id="home-module-panel-log"
        aria-labelledby="home-module-tab-log"
        hidden={activeModule !== "log"}
      >
        <TrainingLogModule homeModule={activeModule} />
      </div>

      <div
        className="home__module-panel"
        role="tabpanel"
        id="home-module-panel-health"
        aria-labelledby="home-module-tab-health"
        hidden={activeModule !== "health"}
      >
        <HealthModule
          homeModule={activeModule}
          initialFrom={healthSeeds.from}
          initialTo={healthSeeds.to}
        />
      </div>

      <div
        className="home__module-panel"
        role="tabpanel"
        id="home-module-panel-plan"
        aria-labelledby="home-module-tab-plan"
        hidden={activeModule !== "plan"}
      >
        <PlanModule homeModule={activeModule} />
      </div>

      <div
        className="home__module-panel"
        role="tabpanel"
        id="home-module-panel-events"
        aria-labelledby="home-module-tab-events"
        hidden={activeModule !== "events"}
      >
        <EventsModule homeModule={activeModule} />
      </div>

      <div
        className="home__module-panel"
        role="tabpanel"
        id="home-module-panel-fueling"
        aria-labelledby="home-module-tab-fueling"
        hidden={activeModule !== "fueling"}
      >
        <FuelingModule homeModule={activeModule} />
      </div>

      <div
        className="home__module-panel"
        role="tabpanel"
        id="home-module-panel-coach"
        aria-labelledby="home-module-tab-coach"
        hidden={activeModule !== "coach"}
      >
        <CoachModule homeModule={activeModule} />
      </div>
    </main>
  );
}
