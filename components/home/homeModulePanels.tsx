"use client";

import type { ReactNode } from "react";
import type { AdvancedFilters } from "@/components/workouts/AdvancedFilterDrawer";
import { CoachModule } from "@/components/coach/CoachModule";
import { EventsModule } from "@/components/events/EventsModule";
import { FuelingModule } from "@/components/fueling/FuelingModule";
import { GoalsModule } from "@/components/goals/GoalsModule";
import { HealthModule } from "@/components/health/HealthModule";
import { PlanModule } from "@/components/plan/PlanModule";
import { TodayModule } from "@/components/today/TodayModule";
import { TrainingLogModule } from "@/components/training-log/TrainingLogModule";
import { WorkoutsModule } from "@/components/workouts/WorkoutsModule";
import {
  HOME_MODULE_OPTIONS,
  type HomeModuleId,
} from "@/lib/homeModule";
import type { ViewModeId } from "@/lib/viewMode";

/** URL-seeded values passed into Workouts on first mount */
export type WorkoutPanelSeeds = {
  from: string;
  to: string;
  view: ViewModeId;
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
};

/** One registry entry: stable id + how to render that module shell */
export type HomeModulePanelEntry = {
  id: HomeModuleId;
  render: (ctx: HomeModulePanelContext) => ReactNode;
};

/** Per-module renderers keyed by id (order comes from HOME_MODULE_OPTIONS) */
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
      initialView={workoutSeeds.view}
      initialFilters={workoutSeeds.filters}
    />
  ),
  goals: ({ active }) => <GoalsModule active={active} />,
  log: ({ active }) => <TrainingLogModule active={active} />,
  health: ({ active, healthSeeds }) => (
    <HealthModule
      active={active}
      initialFrom={healthSeeds.from}
      initialTo={healthSeeds.to}
    />
  ),
  events: ({ active }) => <EventsModule active={active} />,
  fueling: ({ active }) => <FuelingModule active={active} />,
  plan: ({ active }) => <PlanModule active={active} />,
  coach: ({ active }) => <CoachModule active={active} />,
};

/** Ordered panel registry aligned with the tab list */
export const HOME_MODULE_PANELS: HomeModulePanelEntry[] =
  HOME_MODULE_OPTIONS.map((option) => ({
    id: option.id,
    render: PANEL_RENDERERS[option.id],
  }));
