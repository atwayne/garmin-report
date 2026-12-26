"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import type { AdvancedFilters } from "@/lib/workoutFilters";
import {
  COACH_MODULE_IDS,
  HEALTH_MODULE_IDS,
  HOME_MODULE_OPTIONS,
  isCoachModuleId,
  isHealthModuleId,
  type CoachModuleId,
  type HealthModuleId,
  type HomeModuleId,
} from "@/lib/homeModule";

/** Shared loading placeholder while a home panel chunk downloads */
const panelLoading = () => <p className="muted">Loading…</p>;

/** Dynamically loaded panel modules — deferred until first visit */
const TodayModule = dynamic(
  () =>
    import("@/components/today/TodayModule").then((mod) => mod.TodayModule),
  { loading: panelLoading },
);
const WorkoutsModule = dynamic(
  () =>
    import("@/components/workouts/WorkoutsModule").then(
      (mod) => mod.WorkoutsModule,
    ),
  { loading: panelLoading },
);
const ChartsModule = dynamic(
  () =>
    import("@/components/workouts/ChartsModule").then(
      (mod) => mod.ChartsModule,
    ),
  { loading: panelLoading },
);
const TrainingLogModule = dynamic(
  () =>
    import("@/components/training-log/TrainingLogModule").then(
      (mod) => mod.TrainingLogModule,
    ),
  { loading: panelLoading },
);
const PlanModule = dynamic(
  () => import("@/components/plan/PlanModule").then((mod) => mod.PlanModule),
  { loading: panelLoading },
);
const GoalsModule = dynamic(
  () =>
    import("@/components/goals/DistanceGoals").then((mod) => mod.GoalsModule),
  { loading: panelLoading },
);
const EventsModule = dynamic(
  () =>
    import("@/components/events/EventsModule").then((mod) => mod.EventsModule),
  { loading: panelLoading },
);
const FuelingModule = dynamic(
  () =>
    import("@/components/fueling/FuelingModule").then(
      (mod) => mod.FuelingModule,
    ),
  { loading: panelLoading },
);
const HealthModule = dynamic(
  () =>
    import("@/components/health/HealthModule").then((mod) => mod.HealthModule),
  { loading: panelLoading },
);
const CoachModule = dynamic(
  () =>
    import("@/components/coach/CoachModule").then((mod) => mod.CoachModule),
  { loading: panelLoading },
);
const LlmHistoryView = dynamic(
  () =>
    import("@/components/coach/LlmHistoryView").then(
      (mod) => mod.LlmHistoryView,
    ),
  { loading: panelLoading },
);
const PeriodReviewsPanel = dynamic(
  () =>
    import("@/components/coach/PeriodReviewsPanel").then(
      (mod) => mod.PeriodReviewsPanel,
    ),
  { loading: panelLoading },
);
const SettingsModule = dynamic(
  () =>
    import("@/components/settings/SettingsModule").then(
      (mod) => mod.SettingsModule,
    ),
  { loading: panelLoading },
);

/** URL-seeded values passed into Workouts / Charts on first mount */
export type WorkoutPanelSeeds = {
  from: string;
  to: string;
  filters: AdvancedFilters;
};

/** URL-seeded values passed into Health on first mount */
export type HealthPanelSeeds = {
  from: string;
  to: string;
};

/** Shared context for every home panel renderer */
export type HomeModulePanelContext = {
  /** Whether this panel is the selected home module */
  active: boolean;
  workoutSeeds: WorkoutPanelSeeds;
  healthSeeds: HealthPanelSeeds;
  /** Active Health leaf when a shared Health panel is showing */
  healthMetric?: HealthModuleId;
  /** Active Coach leaf when a shared Coach panel is showing */
  coachSection?: CoachModuleId;
};

/** One registry entry: stable id + how to render that module shell */
export type HomeModulePanelEntry = {
  id: HomeModuleId;
  render: (ctx: HomeModulePanelContext) => ReactNode;
};

/** Shared Health leaf renderer — all five L2 leaves use one HealthModule instance */
function renderHealthPanel({
  active,
  healthSeeds,
  healthMetric,
}: HomeModulePanelContext): ReactNode {
  return (
    <HealthModule
      metric={healthMetric ?? "hrv"}
      active={active}
      initialFrom={healthSeeds.from}
      initialTo={healthSeeds.to}
    />
  );
}

/** Per-leaf renderers keyed by id (order comes from HOME_MODULE_OPTIONS) */
const PANEL_RENDERERS: Record<
  HomeModuleId,
  HomeModulePanelEntry["render"]
> = {
  today: ({ active }) => <TodayModule active={active} />,
  workouts: ({ active, workoutSeeds }) => (
    <WorkoutsModule
      active={active}
      initialFrom={workoutSeeds.from}
      initialTo={workoutSeeds.to}
      initialFilters={workoutSeeds.filters}
    />
  ),
  charts: ({ active, workoutSeeds }) => (
    <ChartsModule
      active={active}
      initialFrom={workoutSeeds.from}
      initialTo={workoutSeeds.to}
    />
  ),
  // Calendar leaf (former Log); id stays `log` for deep links
  log: ({ active }) => <TrainingLogModule active={active} />,
  plan: ({ active }) => <PlanModule active={active} />,
  goals: ({ active }) => <GoalsModule active={active} />,
  events: ({ active }) => <EventsModule active={active} />,
  fueling: ({ active }) => <FuelingModule active={active} />,
  // Health leaves share one mounted HealthModule (see page.tsx)
  hrv: renderHealthPanel,
  sleep: renderHealthPanel,
  "body-battery": renderHealthPanel,
  "resting-hr": renderHealthPanel,
  "vo2-max": renderHealthPanel,
  // Ask Coach + Training Memories share one mounted CoachModule (see page.tsx)
  "ask-coach": ({ active, coachSection }) => (
    <CoachModule section={coachSection ?? "ask-coach"} active={active} />
  ),
  "training-memories": ({ active, coachSection }) => (
    <CoachModule
      section={coachSection ?? "training-memories"}
      active={active}
    />
  ),
  // Period Reviews is its own Coach leaf panel (not shared with CoachModule)
  "period-reviews": ({ active }) => <PeriodReviewsPanel active={active} />,
  // LLM History is its own Coach leaf panel (not shared with CoachModule)
  "llm-history": ({ active }) => <LlmHistoryView active={active} />,
  settings: ({ active }) => <SettingsModule active={active} />,
};

/** Ordered panel registry aligned with the left-nav leaf list */
export const HOME_MODULE_PANELS: HomeModulePanelEntry[] =
  HOME_MODULE_OPTIONS.map((option) => ({
    id: option.id,
    render: PANEL_RENDERERS[option.id],
  }));

/**
 * Panels that mount one-to-one with a leaf.
 * Health chart leaves and Ask Coach / Memories share a single instance instead.
 * Period Reviews and LLM History stay standalone under the Coach nav group.
 */
export const STANDALONE_HOME_MODULE_PANELS: HomeModulePanelEntry[] =
  HOME_MODULE_PANELS.filter(
    (panel) => !isHealthModuleId(panel.id) && !isCoachModuleId(panel.id),
  );

/** Shared Health panel entry (one instance for every Health L2 leaf) */
export const SHARED_HEALTH_PANEL: HomeModulePanelEntry = {
  id: HEALTH_MODULE_IDS[0],
  render: PANEL_RENDERERS[HEALTH_MODULE_IDS[0]],
};

/** Shared Coach panel entry (one instance for Ask Coach + Memories) */
export const SHARED_COACH_PANEL: HomeModulePanelEntry = {
  id: COACH_MODULE_IDS[0],
  render: PANEL_RENDERERS[COACH_MODULE_IDS[0]],
};
