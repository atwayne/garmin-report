"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getDefaultHealthRange } from "@/components/health/HealthModule";
import { DesktopModuleShell } from "@/components/home/DesktopModuleShell";
import {
  SHARED_COACH_PANEL,
  SHARED_HEALTH_PANEL,
  STANDALONE_HOME_MODULE_PANELS,
} from "@/components/home/homeModulePanels";
import {
  getDefaultWorkoutRange,
  readAdvancedFilters,
} from "@/components/workouts/WorkoutsModule";
import {
  isCoachModuleId,
  isHealthModuleId,
  resolveHomeModuleId,
  resolveInitialHomeModule,
  type CoachModuleId,
  type HealthModuleId,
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

/** Module shell: panels stay mounted so switching leaves keeps state */
function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const defaultWorkoutRange = useMemo(() => getDefaultWorkoutRange(), []);
  const defaultHealthRange = useMemo(() => getDefaultHealthRange(), []);

  // Seed module + date URL state once; modules keep their own state after that
  const initialModule: HomeModuleId = resolveInitialHomeModule(searchParams);

  const [activeModule, setActiveModule] =
    useState<HomeModuleId>(initialModule);

  // Remember last Health / Coach leaf so shared panels keep the right view
  const [lastHealthMetric, setLastHealthMetric] = useState<HealthModuleId>(
    () => (isHealthModuleId(initialModule) ? initialModule : "hrv"),
  );
  const [lastCoachSection, setLastCoachSection] = useState<CoachModuleId>(
    () => (isCoachModuleId(initialModule) ? initialModule : "ask-coach"),
  );

  const healthActive = isHealthModuleId(activeModule);
  const coachActive = isCoachModuleId(activeModule);
  const healthMetric = healthActive ? activeModule : lastHealthMetric;
  const coachSection = coachActive ? activeModule : lastCoachSection;

  // Page owns `module` on first load so `/` gains a stable bookmarkable value
  useEffect(() => {
    setHomeModuleInUrl(router, activeModule);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed once on mount
  }, []);

  // Deep links (e.g. Today → Plan) update search params without remounting.
  // Only react to URL changes — including activeModule here reverts nav clicks
  // before router.replace lands, and races Workouts/Charts/Health URL merges.
  const moduleParam = searchParams.get("module");
  useEffect(() => {
    // Ignore bare `/` until the seed effect writes a module value
    if (!moduleParam) return;
    const fromUrl = resolveHomeModuleId(moduleParam);
    if (!fromUrl) return;
    setActiveModule((current) => (current === fromUrl ? current : fromUrl));
    if (isHealthModuleId(fromUrl)) setLastHealthMetric(fromUrl);
    if (isCoachModuleId(fromUrl)) setLastCoachSection(fromUrl);
  }, [moduleParam]);

  /** Keep `module` in the address bar in sync for every nav selection */
  const handleModuleChange = (moduleId: HomeModuleId) => {
    setActiveModule(moduleId);
    if (isHealthModuleId(moduleId)) setLastHealthMetric(moduleId);
    if (isCoachModuleId(moduleId)) setLastCoachSection(moduleId);
    setHomeModuleInUrl(router, moduleId);
  };

  const workoutSeeds = useMemo(
    () => ({
      from: searchParams.get("from") || defaultWorkoutRange.from,
      to: searchParams.get("to") || defaultWorkoutRange.to,
      filters: readAdvancedFilters(searchParams),
    }),
    // Only seed from the URL on first render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const healthSeeds = useMemo(
    () => ({
      // When landing on a Health leaf, reuse URL from/to; otherwise this month
      from:
        isHealthModuleId(initialModule) && searchParams.get("from")
          ? searchParams.get("from")!
          : defaultHealthRange.from,
      to:
        isHealthModuleId(initialModule) && searchParams.get("to")
          ? searchParams.get("to")!
          : defaultHealthRange.to,
    }),
    // Only seed from the URL on first render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const panelContextBase = {
    workoutSeeds,
    healthSeeds,
    healthMetric,
    coachSection,
  };

  return (
    <DesktopModuleShell
      activeModule={activeModule}
      onModuleChange={handleModuleChange}
    >
      {/* Keep standalone panels mounted; hide inactive ones to preserve state */}
      {STANDALONE_HOME_MODULE_PANELS.map((panel) => (
        <div
          key={panel.id}
          className="home__module-panel"
          role="tabpanel"
          id={`home-module-panel-${panel.id}`}
          aria-labelledby={`home-module-tab-${panel.id}`}
          hidden={activeModule !== panel.id}
        >
          {panel.render({
            ...panelContextBase,
            active: activeModule === panel.id,
          })}
        </div>
      ))}

      {/* One HealthModule for all Health L2 leaves */}
      <div
        className="home__module-panel"
        role="tabpanel"
        id={`home-module-panel-${healthMetric}`}
        aria-labelledby={`home-module-tab-${healthMetric}`}
        hidden={!healthActive}
      >
        {SHARED_HEALTH_PANEL.render({
          ...panelContextBase,
          active: healthActive,
          healthMetric,
        })}
      </div>

      {/* One CoachModule for Ask Coach + Training Memories */}
      <div
        className="home__module-panel"
        role="tabpanel"
        id={`home-module-panel-${coachSection}`}
        aria-labelledby={`home-module-tab-${coachSection}`}
        hidden={!coachActive}
      >
        {SHARED_COACH_PANEL.render({
          ...panelContextBase,
          active: coachActive,
          coachSection,
        })}
      </div>
    </DesktopModuleShell>
  );
}
