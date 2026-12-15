"use client";

import type { ReactNode } from "react";
import type { AdvancedFilters } from "@/components/AdvancedFilterDrawer";
import { CoachModule } from "@/components/CoachModule";
import { EventsModule } from "@/components/EventsModule";
import { FuelingModule } from "@/components/FuelingModule";
import { GoalsModule } from "@/components/GoalsModule";
import { HealthModule } from "@/components/HealthModule";
import { PlanModule } from "@/components/PlanModule";
import { TrainingLogModule } from "@/components/TrainingLogModule";
import { WorkoutsModule } from "@/components/WorkoutsModule";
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
  activeModule: HomeModuleId;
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
  workouts: ({ activeModule, workoutSeeds }) => (
    <WorkoutsModule
      homeModule={activeModule}
      initialFrom={workoutSeeds.from}
      initialTo={workoutSeeds.to}
      initialView={workoutSeeds.view}
      initialFilters={workoutSeeds.filters}
    />
  ),
  goals: ({ activeModule }) => <GoalsModule homeModule={activeModule} />,
  log: ({ activeModule }) => (
    <TrainingLogModule homeModule={activeModule} />
  ),
  health: ({ activeModule, healthSeeds }) => (
    <HealthModule
      homeModule={activeModule}
      initialFrom={healthSeeds.from}
      initialTo={healthSeeds.to}
    />
  ),
  events: ({ activeModule }) => <EventsModule homeModule={activeModule} />,
  fueling: ({ activeModule }) => (
    <FuelingModule homeModule={activeModule} />
  ),
  plan: ({ activeModule }) => <PlanModule homeModule={activeModule} />,
  coach: ({ activeModule }) => <CoachModule homeModule={activeModule} />,
};

/** Ordered panel registry aligned with the tab list */
export const HOME_MODULE_PANELS: HomeModulePanelEntry[] =
  HOME_MODULE_OPTIONS.map((option) => ({
    id: option.id,
    render: PANEL_RENDERERS[option.id],
  }));
