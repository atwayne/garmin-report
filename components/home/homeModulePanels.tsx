"use client";

import type { ReactNode } from "react";
import type { AdvancedFilters } from "@/components/workouts/AdvancedFilterDrawer";
import { ChartsModule } from "@/components/workouts/ChartsModule";
import { CoachModule } from "@/components/coach/CoachModule";
import { LlmHistoryModule } from "@/components/coach/LlmHistoryModule";
import { EventsModule } from "@/components/events/EventsModule";
import { FuelingModule } from "@/components/fueling/FuelingModule";
import { GoalsModule } from "@/components/goals/GoalsModule";
import { HealthModule } from "@/components/health/HealthModule";
import { PlanModule } from "@/components/plan/PlanModule";
import { TodayModule } from "@/components/today/TodayModule";
import { TrainingLogModule } from "@/components/training-log/TrainingLogModule";
import { WorkoutsModule } from "@/components/workouts/WorkoutsModule";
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
  hrv: ({ active, healthSeeds, healthMetric }) => (
    <HealthModule
      metric={healthMetric ?? "hrv"}
      active={active}
      initialFrom={healthSeeds.from}
      initialTo={healthSeeds.to}
    />
  ),
  sleep: ({ active, healthSeeds, healthMetric }) => (
    <HealthModule
      metric={healthMetric ?? "sleep"}
      active={active}
      initialFrom={healthSeeds.from}
      initialTo={healthSeeds.to}
    />
  ),
  "body-battery": ({ active, healthSeeds, healthMetric }) => (
    <HealthModule
      metric={healthMetric ?? "body-battery"}
      active={active}
      initialFrom={healthSeeds.from}
      initialTo={healthSeeds.to}
    />
  ),
  "resting-hr": ({ active, healthSeeds, healthMetric }) => (
    <HealthModule
      metric={healthMetric ?? "resting-hr"}
      active={active}
      initialFrom={healthSeeds.from}
      initialTo={healthSeeds.to}
    />
  ),
  "vo2-max": ({ active, healthSeeds, healthMetric }) => (
    <HealthModule
      metric={healthMetric ?? "vo2-max"}
      active={active}
      initialFrom={healthSeeds.from}
      initialTo={healthSeeds.to}
    />
  ),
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
  // LLM History is its own Coach leaf panel (not shared with CoachModule)
  "llm-history": ({ active }) => <LlmHistoryModule active={active} />,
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
 * LLM History stays standalone under the Coach nav group.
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
