"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DesktopModuleShell } from "@/components/home/DesktopModuleShell";
import {
  SHARED_COACH_PANEL,
  SHARED_HEALTH_PANEL,
  STANDALONE_HOME_MODULE_PANELS,
} from "@/components/home/homeModulePanels";
import {
  getDefaultHealthRange,
  getDefaultWorkoutRange,
} from "@/lib/homeRanges";
import {
  HOME_MODULES,
  isCoachModuleId,
  isHealthModuleId,
  resolveHomeModuleId,
  resolveInitialHomeModule,
  type CoachModuleId,
  type HealthModuleId,
  type HomeModuleId,
} from "@/lib/homeModule";
import type { IdeTab } from "@/lib/ideLayout";
import { setHomeModuleInUrl } from "@/lib/homeUrl";
import { readAdvancedFilters } from "@/lib/workoutFilters";

/** Home page wrapper so useSearchParams is under Suspense */
export default function HomePage() {
  return (
    <Suspense fallback={<p className="muted">Loading report…</p>}>
      <HomePageContent />
    </Suspense>
  );
}

/** Module shell: first visit mounts a panel; later visits keep it hidden to preserve state */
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

  /**
   * Panels that have been activated at least once.
   * First activation mounts the panel; afterward it stays mounted + hidden.
   */
  const [visitedModules, setVisitedModules] = useState<Set<HomeModuleId>>(
    () => new Set([initialModule]),
  );
  /** Tabs currently shown in the editor strip; closing hides without unmounting */
  const [openTabs, setOpenTabs] = useState<HomeModuleId[]>(() => [
    initialModule,
  ]);

  const healthActive = isHealthModuleId(activeModule);
  const coachActive = isCoachModuleId(activeModule);
  const healthMetric = healthActive ? activeModule : lastHealthMetric;
  const coachSection = coachActive ? activeModule : lastCoachSection;

  /** Shared Health panel mounts after any Health leaf is visited */
  const healthVisited =
    healthActive ||
    [...visitedModules].some((id) => isHealthModuleId(id));
  /** Shared Coach panel mounts after Ask Coach / Memories is visited */
  // Period Reviews and LLM History mount as standalone panels.
  const coachVisited =
    coachActive ||
    [...visitedModules].some((id) => isCoachModuleId(id));

  /** Mark a leaf as visited so its panel stays mounted for state */
  const markVisited = (moduleId: HomeModuleId) => {
    setVisitedModules((prev) => {
      if (prev.has(moduleId)) return prev;
      const next = new Set(prev);
      next.add(moduleId);
      return next;
    });
    // Reopening a module from the explorer puts its tab back on the strip
    setOpenTabs((prev) => (prev.includes(moduleId) ? prev : [...prev, moduleId]));
  };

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
    markVisited(fromUrl);
    if (isHealthModuleId(fromUrl)) setLastHealthMetric(fromUrl);
    if (isCoachModuleId(fromUrl)) setLastCoachSection(fromUrl);
  }, [moduleParam]);

  /** Keep `module` in the address bar in sync for every nav selection */
  const handleModuleChange = (moduleId: HomeModuleId) => {
    setActiveModule(moduleId);
    markVisited(moduleId);
    if (isHealthModuleId(moduleId)) setLastHealthMetric(moduleId);
    if (isCoachModuleId(moduleId)) setLastCoachSection(moduleId);
    setHomeModuleInUrl(router, moduleId);
  };

  /** Hide a tab; keep the panel mounted so module state survives */
  const handleTabClose = (tabId: string) => {
    const moduleId = resolveHomeModuleId(tabId);
    if (!moduleId || openTabs.length <= 1) return;
    const next = openTabs.filter((id) => id !== moduleId);
    setOpenTabs(next);
    // Closing the active tab focuses the nearest remaining editor
    if (moduleId === activeModule) {
      const fallback = next[next.length - 1];
      if (fallback) handleModuleChange(fallback);
    }
  };

  const editorTabs: IdeTab[] = openTabs.map((id) => ({
    id,
    label: HOME_MODULES[id].label,
    active: id === activeModule,
  }));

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
      tabs={editorTabs}
      onTabSelect={(tabId) => {
        const moduleId = resolveHomeModuleId(tabId);
        if (moduleId) handleModuleChange(moduleId);
      }}
      onTabClose={handleTabClose}
    >
      {/* Mount standalone panels on first visit; hide inactive ones afterward */}
      {STANDALONE_HOME_MODULE_PANELS.map((panel) => {
        if (!visitedModules.has(panel.id)) return null;
        return (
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
        );
      })}

      {/* One HealthModule for all Health L2 leaves */}
      {healthVisited ? (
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
      ) : null}

      {/* One CoachModule for Ask Coach + Training Memories */}
      {coachVisited ? (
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
      ) : null}
    </DesktopModuleShell>
  );
}
