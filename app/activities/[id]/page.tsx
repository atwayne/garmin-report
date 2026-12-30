"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ActivityDetailHeader } from "@/components/activity-detail/ActivityDetailHeader";
import { ActivityLapsPanel } from "@/components/activity-detail/ActivityLapsPanel";
import { ActivityPlanComparePanel } from "@/components/activity-detail/ActivityPlanComparePanel";
import { CoachAnalyse } from "@/components/activity-detail/CoachAnalyse";
import { WorkoutFueling } from "@/components/activity-detail/WorkoutFueling";
import { WorkoutNote } from "@/components/activity-detail/WorkoutNote";
import { WorkoutPlanLink } from "@/components/activity-detail/WorkoutPlanLink";
import { DesktopModuleShell } from "@/components/home/DesktopModuleShell";
import {
  findFastestLapIndex,
  matchesLapTypeFilter,
  uniqueLapIntensities,
  type LapTypeFilterId,
} from "@/lib/laps";
import {
  DEFAULT_HOME_MODULE,
  HOME_MODULES,
  resolveHomeModuleId,
  type HomeModuleId,
} from "@/lib/homeModule";
import type { IdeTab } from "@/lib/ideLayout";
import { serializeHomeSearchParams } from "@/lib/homeUrl";
import { useActivityDetail } from "@/lib/useActivityDetail";
import { isIntervalWorkIntensity } from "@/lib/workoutCompare";

/** Detail page wrapper with Suspense for useSearchParams */
export default function ActivityDetailPage() {
  return (
    <Suspense fallback={<p className="muted">Loading activity…</p>}>
      <ActivityDetailContent />
    </Suspense>
  );
}

/** Loads and renders a single running activity with FIT laps */
function ActivityDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activity, loading, error } = useActivityDetail(params.id);
  const [lapTypeFilter, setLapTypeFilter] = useState<LapTypeFilterId>("all");
  /** When on, hide warmup / recovery / cooldown / other non-work steps */
  const [intervalsOnly, setIntervalsOnly] = useState(true);

  // Highlight the module that opened this detail page in the left nav
  const activeModule: HomeModuleId =
    resolveHomeModuleId(searchParams.get("module")) ?? DEFAULT_HOME_MODULE;

  // Return to the source home module with whatever context the list passed through
  const backHref = useMemo(() => {
    const query = serializeHomeSearchParams(
      new URLSearchParams(searchParams.toString()),
    );
    return query ? `/?${query}` : "/";
  }, [searchParams]);

  // Label the back link with the originating module when known
  const backLabel = useMemo(() => {
    const moduleParam = searchParams.get("module");
    const resolved = resolveHomeModuleId(moduleParam);
    if (resolved) {
      return `← Back to ${HOME_MODULES[resolved].label}`;
    }
    return "← Back to list";
  }, [searchParams]);

  /** Leave detail and open the chosen home leaf */
  const handleModuleChange = (moduleId: HomeModuleId) => {
    router.push(`/?module=${moduleId}`);
  };

  /** Origin module tab plus the open activity editor */
  const activityTabs = (activityLabel: string, activityActive: boolean): IdeTab[] => [
    {
      id: activeModule,
      label: HOME_MODULES[activeModule].label,
      active: !activityActive,
    },
    { id: "activity", label: activityLabel, active: activityActive },
  ];

  /** Tab click: origin module returns to the list; activity stays here */
  const handleTabSelect = (tabId: string) => {
    if (tabId === "activity") return;
    const moduleId = resolveHomeModuleId(tabId);
    if (moduleId) handleModuleChange(moduleId);
  };

  /** Closing the activity tab returns to the originating module */
  const handleTabClose = (tabId: string) => {
    if (tabId === "activity" || tabId === activeModule) {
      router.push(backHref);
    }
  };

  // Reset lap filters when a new activity finishes loading
  useEffect(() => {
    if (!activity) return;
    setLapTypeFilter("all");
    setIntervalsOnly(true);
  }, [activity?.activityId]);

  // Filter chips come only from intensities present on this activity
  const lapTypeOptions = useMemo(() => {
    if (!activity) return [] as string[];
    return uniqueLapIntensities(activity.laps);
  }, [activity]);

  // Visible laps for the active type filter
  const filteredLaps = useMemo(() => {
    if (!activity) return [];
    return activity.laps.filter((lap) =>
      matchesLapTypeFilter(lap, lapTypeFilter),
    );
  }, [activity, lapTypeFilter]);

  // Fastest lap across the whole activity (lowest positive pace)
  const fastestLapIndex = useMemo(() => {
    if (!activity) return null;
    return findFastestLapIndex(activity.laps);
  }, [activity]);

  // Plan-vs-actual rows, optionally limited to interval/active work steps
  const visibleWorkoutSteps = useMemo(() => {
    const steps = activity?.workoutComparison?.steps ?? [];
    if (!intervalsOnly) return steps;
    return steps.filter((step) => isIntervalWorkIntensity(step.intensity));
  }, [activity, intervalsOnly]);

  if (loading) {
    return (
      <DesktopModuleShell
        activeModule={activeModule}
        onModuleChange={handleModuleChange}
        tabs={activityTabs("Activity", true)}
        onTabSelect={handleTabSelect}
        onTabClose={handleTabClose}
        editorCrumb="Activity"
        statusLabel="Loading activity"
      >
        <p className="muted">Loading activity…</p>
      </DesktopModuleShell>
    );
  }

  if (error) {
    return (
      <DesktopModuleShell
        activeModule={activeModule}
        onModuleChange={handleModuleChange}
        tabs={activityTabs("Activity", true)}
        onTabSelect={handleTabSelect}
        onTabClose={handleTabClose}
        editorCrumb="Activity"
        statusLabel="Activity"
      >
        <Link className="back-link" href={backHref}>
          {backLabel}
        </Link>
        <p className="error">{error}</p>
      </DesktopModuleShell>
    );
  }

  if (!activity) {
    return (
      <DesktopModuleShell
        activeModule={activeModule}
        onModuleChange={handleModuleChange}
        tabs={activityTabs("Activity", true)}
        onTabSelect={handleTabSelect}
        onTabClose={handleTabClose}
        editorCrumb="Activity"
        statusLabel="Activity"
      >
        <Link className="back-link" href={backHref}>
          {backLabel}
        </Link>
        <p className="muted">Activity not found.</p>
      </DesktopModuleShell>
    );
  }

  return (
    <DesktopModuleShell
      activeModule={activeModule}
      onModuleChange={handleModuleChange}
      tabs={activityTabs(activity.activityName || "Activity", true)}
      onTabSelect={handleTabSelect}
      onTabClose={handleTabClose}
      editorCrumb={activity.activityName || "Activity"}
      statusLabel={activity.activityName || "Activity"}
    >
      <Link className="back-link" href={backHref}>
        {backLabel}
      </Link>

      <ActivityDetailHeader activity={activity} />

      {/* Manual link to a scheduled plan day (feeds coach analysis) */}
      <WorkoutPlanLink activityId={activity.activityId} />

      {/* Lap table first; notes / plan compare / coach follow below (issue #8) */}
      <ActivityLapsPanel
        activity={activity}
        lapTypeFilter={lapTypeFilter}
        lapTypeOptions={lapTypeOptions}
        filteredLaps={filteredLaps}
        fastestLapIndex={fastestLapIndex}
        onLapTypeFilterChange={setLapTypeFilter}
      />

      {/* Athlete context saved with the workout and sent to coach analysis */}
      <WorkoutNote activityId={activity.activityId} />

      {/* Gel / water log toggled from the fueling icon; feeds coach analysis */}
      <WorkoutFueling activityId={activity.activityId} />

      {activity.workoutComparison ? (
        <ActivityPlanComparePanel
          workoutName={activity.workoutComparison.workoutName}
          visibleSteps={visibleWorkoutSteps}
          intervalsOnly={intervalsOnly}
          onIntervalsOnlyChange={setIntervalsOnly}
        />
      ) : null}

      <CoachAnalyse activityId={activity.activityId} />
    </DesktopModuleShell>
  );
}
